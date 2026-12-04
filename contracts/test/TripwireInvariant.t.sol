// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {Tripwire, ITapeProcessor, IERC20Min} from "../src/Tripwire.sol";
import {MockProcessor} from "./mocks/MockProcessor.sol";
import {MockToken} from "./mocks/MockToken.sol";

/// Drives random checks / deposits / withdrawals and records ghost totals.
contract Handler is Test {
    Tripwire public tw;
    MockToken public token;
    address public agent;
    address public owner;
    address public author;
    address public protocol;
    address public payee = address(0xBEEF);
    uint256 public pid;

    uint256 public ghostDeposited;
    uint256 public ghostWithdrawn;
    uint256 public maxPerPaymentAllowed; // largest amount ever allowed
    uint256 public perPaymentCap; // in raw units
    uint256 public allowedToday; // sum of allowed amounts for the current day
    uint64 public currentDay;
    uint256 public violations; // allowed spends above caps

    constructor(Tripwire _tw, MockToken _t, uint256 _pid, address _agent, address _owner, address _author, address _protocol, uint256 _perCap) {
        tw = _tw; token = _t; pid = _pid; agent = _agent; owner = _owner; author = _author; protocol = _protocol; perPaymentCap = _perCap;
        currentDay = uint64(block.timestamp / 1 days);
    }

    function check(uint256 amount, bool known, uint32 warp) external {
        warp = uint32(bound(warp, 0, 2 days));
        vm.warp(block.timestamp + warp);
        uint64 day = uint64(block.timestamp / 1 days);
        if (day != currentDay) { currentDay = day; allowedToday = 0; }
        amount = bound(amount, 0, 80e6);
        vm.prank(agent);
        bool ok = tw.check(pid, Tripwire.Action(known ? payee : address(0xDEAD), amount, 0, 0));
        if (ok) {
            allowedToday += amount;
            if (amount > maxPerPaymentAllowed) maxPerPaymentAllowed = amount;
        }
    }

    function deposit(uint256 amt) external {
        amt = bound(amt, 0, 1e6);
        token.mint(owner, amt);
        vm.startPrank(owner);
        token.approve(address(tw), amt);
        tw.deposit(pid, amt);
        vm.stopPrank();
        ghostDeposited += amt;
    }

    function withdraw(bool forAuthor) external {
        address who = forAuthor ? author : protocol;
        uint256 e = tw.earnings(who);
        vm.prank(who);
        tw.withdraw();
        ghostWithdrawn += e;
    }
}

contract TripwireInvariantTest is StdInvariant, Test {
    Tripwire tw; MockToken token; Handler h;
    address protocol = address(0xB0B); address author = address(0xA11CE);
    address owner = address(0x0A); address agent = address(0xA6);
    uint256 pid; uint256 initialDeposit = 5e6;

    function setUp() public {
        MockProcessor proc = new MockProcessor();
        token = new MockToken();
        tw = new Tripwire(ITapeProcessor(address(proc)), IERC20Min(address(token)), protocol);
        proc.setOwner(3, author); proc.setOwner(2, author); proc.setOwner(4, author);
        vm.startPrank(author);
        uint256 gPayee = tw.registerGuard(2, Tripwire.Kind.PayeeAllowlist, 100);
        uint256 gPer = tw.registerGuard(3, Tripwire.Kind.PerPaymentCap, 100);
        uint256 gDaily = tw.registerGuard(3, Tripwire.Kind.DailyCap, 100);
        vm.stopPrank();
        uint256[] memory ids = new uint256[](3); uint32[] memory ps = new uint32[](3);
        ids[0] = gPayee; ps[0] = 0; ids[1] = gPer; ps[1] = 2000; ids[2] = gDaily; ps[2] = 5000; // 20 / payment, 50 / day (unit 0.01)
        vm.startPrank(owner);
        pid = tw.createPolicy(agent, 1e4, ids, ps);
        tw.setAllowed(pid, address(0xBEEF), true);
        token.mint(owner, initialDeposit);
        token.approve(address(tw), type(uint256).max);
        tw.deposit(pid, initialDeposit);
        vm.stopPrank();
        h = new Handler(tw, token, pid, agent, owner, author, protocol, 20e6);
        // Handler pranks as agent/owner/author/protocol itself; give it nothing else.
        targetContract(address(h));
    }

    /// Money is conserved: token held by Tripwire = prepaid balance + unclaimed earnings.
    function invariant_feesConserved() public view {
        (, , , uint256 balance, , , , ) = tw.getPolicy(pid);
        uint256 unclaimed = tw.earnings(author) + tw.earnings(protocol);
        assertEq(token.balanceOf(address(tw)), balance + unclaimed, "token != balance + earnings");
        assertEq(balance + unclaimed + h.ghostWithdrawn(), initialDeposit + h.ghostDeposited(), "deposits != balance + earnings + withdrawn");
    }

    /// No single allowed payment ever exceeded the per-payment cap.
    function invariant_perPaymentCapNeverExceeded() public view {
        assertLe(h.maxPerPaymentAllowed(), h.perPaymentCap());
    }

    /// The contract's spentToday never exceeds the daily cap (50.00).
    function invariant_dailySpendWithinCap() public view {
        (, , , , uint256 spent, , , ) = tw.getPolicy(pid);
        assertLe(spent, 50e6);
        assertLe(h.allowedToday(), 50e6);
    }

    /// Protocol cut never exceeds the 20% cap.
    function invariant_protocolBpsCapped() public view {
        assertLe(tw.protocolBps(), tw.MAX_PROTOCOL_BPS());
    }
}
