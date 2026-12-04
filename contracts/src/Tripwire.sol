// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ITapeProcessor} from "./ITapeProcessor.sol";
import {IERC20Min} from "./IERC20Min.sol";

/// @title Tripwire
/// @notice Onchain guardrails. Policies stack guards; each guard is a TapeOut circuit that
///         decides allow/deny. Circuit authors earn a fee per evaluation. Fails closed.
contract Tripwire {
    enum Kind { DailyCap, PerPaymentCap, PayeeAllowlist, Breaker, SlippageBand }

    struct Guard {
        address author;
        uint256 circuitId;
        Kind kind;
        uint128 fee; // fee-token units per evaluation
        bool active;
    }

    struct Policy {
        address owner;
        address consumer; // wallet / agent / router allowed to call check()
        uint64 unit;      // amount scaling: scaled = amount / unit (saturating to uint32)
        uint256 balance;  // prepaid fee balance
        uint64 day;       // day index of spentToday
        uint256 spentToday;
        uint256[] guardIds;
        uint32[] params;  // per guard: cap / threshold / maxBps (unused for allowlist)
        uint32 strikes;
    }

    struct Action {
        address payee;
        uint256 amount;
        uint256 quotedOut; // slippage guard only
        uint256 minOut;    // slippage guard only
    }

    ITapeProcessor public immutable processor;
    IERC20Min public immutable feeToken;
    address public immutable protocol;
    uint16 public constant MAX_PROTOCOL_BPS = 2000;
    uint16 public protocolBps = 1000;

    Guard[] public guards;
    Policy[] internal policies;
    mapping(uint256 => mapping(address => bool)) public allowed; // policy => payee
    mapping(address => uint256) public earnings; // author / protocol => claimable

    event GuardRegistered(uint256 indexed guardId, address indexed author, uint256 circuitId, Kind kind, uint128 fee);
    event PolicyCreated(uint256 indexed policyId, address indexed owner, address indexed consumer);
    event Deposited(uint256 indexed policyId, uint256 amount);
    event Decision(uint256 indexed policyId, uint256 indexed guardId, bool allowed, uint256 input, uint256 output);
    event Checked(uint256 indexed policyId, bool allowed, address payee, uint256 amount);

    error NotOwner();
    error NotConsumer();
    error BadLength();
    error UnknownGuard();
    error InactiveGuard();
    error TransferFailed();
    error FeeTooHigh();
    error NotCircuitOwner();
    error BadPinout();

    constructor(ITapeProcessor _processor, IERC20Min _feeToken, address _protocol) {
        processor = _processor;
        feeToken = _feeToken;
        protocol = _protocol;
    }

    // ───────────────────────── registry ─────────────────────────

    function registerGuard(uint256 circuitId, Kind kind, uint128 fee) external returns (uint256 id) {
        if (processor.ownerOf(circuitId) != msg.sender) revert NotCircuitOwner();
        (uint32 nIn, uint32 nOut, uint32 nState,) = processor.circuitInfo(circuitId);
        if (nIn != _inBits(kind) || nOut != 1 || nState != 0) revert BadPinout();
        id = guards.length;
        guards.push(Guard(msg.sender, circuitId, kind, fee, true));
        emit GuardRegistered(id, msg.sender, circuitId, kind, fee);
    }

    function setGuardActive(uint256 guardId, bool active) external {
        if (guardId >= guards.length) revert UnknownGuard();
        if (guards[guardId].author != msg.sender) revert NotOwner();
        guards[guardId].active = active;
    }

    function guardCount() external view returns (uint256) { return guards.length; }
    function policyCount() external view returns (uint256) { return policies.length; }

    // ───────────────────────── policies ─────────────────────────

    function createPolicy(address consumer, uint64 unit, uint256[] calldata guardIds, uint32[] calldata params)
        external
        returns (uint256 id)
    {
        if (guardIds.length != params.length) revert BadLength();
        for (uint256 i; i < guardIds.length; i++) {
            if (guardIds[i] >= guards.length) revert UnknownGuard();
            if (!guards[guardIds[i]].active) revert InactiveGuard();
        }
        id = policies.length;
        Policy storage p = policies.push();
        p.owner = msg.sender;
        p.consumer = consumer;
        p.unit = unit == 0 ? 1 : unit;
        p.guardIds = guardIds;
        p.params = params;
        emit PolicyCreated(id, msg.sender, consumer);
    }

    function setAllowed(uint256 policyId, address payee, bool ok) external {
        if (policies[policyId].owner != msg.sender) revert NotOwner();
        allowed[policyId][payee] = ok;
    }

    function deposit(uint256 policyId, uint256 amount) external {
        policies[policyId].balance += amount;
        if (!feeToken.transferFrom(msg.sender, address(this), amount)) revert TransferFailed();
        emit Deposited(policyId, amount);
    }

    function getPolicy(uint256 policyId)
        external
        view
        returns (address owner, address consumer, uint64 unit, uint256 balance, uint256 spentToday, uint32 strikes, uint256[] memory guardIds, uint32[] memory params)
    {
        Policy storage p = policies[policyId];
        return (p.owner, p.consumer, p.unit, p.balance, p.day == _today() ? p.spentToday : 0, p.strikes, p.guardIds, p.params);
    }

    // ───────────────────────── check ─────────────────────────

    /// @notice Evaluate all guards. Returns false (and records strike) on first deny. Fails closed.
    function check(uint256 policyId, Action calldata a) external returns (bool ok) {
        Policy storage p = policies[policyId];
        if (msg.sender != p.consumer && msg.sender != p.owner) revert NotConsumer();

        uint64 today = _today();
        if (p.day != today) { p.day = today; p.spentToday = 0; }

        ok = true;
        uint256 n = p.guardIds.length;
        for (uint256 i; i < n; i++) {
            uint256 gid = p.guardIds[i];
            Guard storage g = guards[gid];
            uint256 input = _buildInput(policyId, p, g.kind, p.params[i], a);
            (bool gOk, uint256 out) = _eval(g.circuitId, input, _inBits(g.kind) / 8);
            _charge(p, g);
            emit Decision(policyId, gid, gOk, input, out);
            if (!gOk) { ok = false; break; }
        }

        if (ok) {
            p.spentToday += a.amount;
        } else {
            p.strikes += 1;
        }
        emit Checked(policyId, ok, a.payee, a.amount);
    }

    function _eval(uint256 circuitId, uint256 input, uint256 nBytes) internal view returns (bool ok, uint256 out) {
        try processor.eval(circuitId, _toBytes(input, nBytes)) returns (bytes memory o) {
            if (o.length != 1) return (false, 0);
            return (uint8(o[0]) & 1 == 1, uint8(o[0]));
        } catch {
            return (false, 0); // fail closed
        }
    }

    function _charge(Policy storage p, Guard storage g) internal {
        uint256 fee = g.fee;
        if (fee == 0) return;
        if (p.balance < fee) fee = p.balance; // never revert a check on low balance; guard still ran
        p.balance -= fee;
        uint256 cut = (fee * protocolBps) / 10_000;
        earnings[protocol] += cut;
        earnings[g.author] += fee - cut;
    }

    function withdraw() external {
        uint256 amt = earnings[msg.sender];
        earnings[msg.sender] = 0;
        if (!feeToken.transfer(msg.sender, amt)) revert TransferFailed();
    }

    function setProtocolBps(uint16 bps) external {
        if (msg.sender != protocol) revert NotOwner();
        if (bps > MAX_PROTOCOL_BPS) revert FeeTooHigh();
        protocolBps = bps;
    }

    // ───────────────────────── input encoding ─────────────────────────
    // Layout: a = bits [0..31], b = bits [32..63]; PayeeAllowlist: bit0.

    function _buildInput(uint256 policyId, Policy storage p, Kind k, uint32 param, Action calldata a)
        internal
        view
        returns (uint256)
    {
        if (k == Kind.DailyCap) return _pack(_scale(p.spentToday + a.amount, p.unit), param);
        if (k == Kind.PerPaymentCap) return _pack(_scale(a.amount, p.unit), param);
        if (k == Kind.Breaker) return _pack(p.strikes, param);
        if (k == Kind.PayeeAllowlist) return allowed[policyId][a.payee] ? 1 : 0;
        // SlippageBand: bps = (quotedOut - minOut) * 10000 / quotedOut; invalid quote => max (deny)
        uint256 bps = (a.quotedOut == 0 || a.minOut > a.quotedOut)
            ? type(uint32).max
            : ((a.quotedOut - a.minOut) * 10_000) / a.quotedOut;
        return _pack(bps > type(uint32).max ? type(uint32).max : uint32(bps), param);
    }

    /// @dev numeric guards take 64 input bits (a:32, b:32); allowlist takes 8 (bit0 used, rest 0).
    function _inBits(Kind k) internal pure returns (uint32) {
        return k == Kind.PayeeAllowlist ? 8 : 64;
    }

    /// @dev little-endian bytes of v: bit i of v == TAP-02 input bit i.
    function _toBytes(uint256 v, uint256 n) internal pure returns (bytes memory b) {
        b = new bytes(n);
        for (uint256 i; i < n; i++) b[i] = bytes1(uint8(v >> (8 * i)));
    }

    function _pack(uint32 a, uint32 b) internal pure returns (uint256) {
        return uint256(a) | (uint256(b) << 32);
    }

    /// @dev Rounds UP: an amount even 1 base unit above a cap must not truncate down to equal the cap.
    function _scale(uint256 value, uint64 unit) internal pure returns (uint32) {
        uint256 s = value / unit + (value % unit == 0 ? 0 : 1);
        return s > type(uint32).max ? type(uint32).max : uint32(s); // saturate, never wrap
    }

    function _today() internal view returns (uint64) {
        return uint64(block.timestamp / 1 days);
    }
}
