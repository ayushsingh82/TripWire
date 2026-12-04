// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Tripwire} from "./Tripwire.sol";
import {IERC20Min} from "./IERC20Min.sol";

/// @title GuardedWallet
/// @notice Enforcing wallet for an AI agent: the agent can only move funds if Tripwire says yes.
///         The wallet must be the `consumer` of `policyId` in Tripwire. The owner can always withdraw.
contract GuardedWallet {
    Tripwire public immutable tripwire;
    uint256 public immutable policyId;
    address public immutable owner;
    address public agent;

    event Paid(address indexed token, address indexed to, uint256 amount);
    event Blocked(address indexed token, address indexed to, uint256 amount);

    error NotOwner();
    error NotAgent();
    error TransferFailed();

    constructor(Tripwire _tripwire, uint256 _policyId, address _owner, address _agent) {
        tripwire = _tripwire;
        policyId = _policyId;
        owner = _owner;
        agent = _agent;
    }

    function setAgent(address a) external {
        if (msg.sender != owner) revert NotOwner();
        agent = a;
    }

    /// @notice Agent entry point. Returns false (and moves nothing) if any guard says no.
    function pay(IERC20Min token, address to, uint256 amount) external returns (bool ok) {
        if (msg.sender != agent) revert NotAgent();
        ok = tripwire.check(policyId, Tripwire.Action(to, amount, 0, 0));
        if (!ok) {
            emit Blocked(address(token), to, amount);
            return false;
        }
        if (!token.transfer(to, amount)) revert TransferFailed();
        emit Paid(address(token), to, amount);
    }

    /// @notice Owner escape hatch (never gated).
    function rescue(IERC20Min token, address to, uint256 amount) external {
        if (msg.sender != owner) revert NotOwner();
        if (!token.transfer(to, amount)) revert TransferFailed();
    }
}
