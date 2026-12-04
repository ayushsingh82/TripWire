// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Tripwire, ITapeProcessor, IERC20Min} from "../src/Tripwire.sol";
import {GuardedWallet} from "../src/GuardedWallet.sol";
import {MockProcessor} from "./mocks/MockProcessor.sol";
import {MockToken} from "./mocks/MockToken.sol";

contract GuardedWalletTest is Test {
    Tripwire tw;
    MockToken token;
    GuardedWallet wallet;
    address owner = address(0x0A);
    address agent = address(0xA6);
    address payee = address(0xBEEF);
    address attacker = address(0xBAD);

    function setUp() public {
        MockProcessor proc = new MockProcessor();
        token = new MockToken();
        tw = new Tripwire(ITapeProcessor(address(proc)), IERC20Min(address(token)), address(0xB0B));
        proc.setOwner(3, address(this)); // LTE-type (3%3==0)
        proc.setOwner(2, address(this)); // BIT
        uint256 gPer = tw.registerGuard(3, Tripwire.Kind.PerPaymentCap, 0);
        uint256 gPayee = tw.registerGuard(2, Tripwire.Kind.PayeeAllowlist, 0);

        uint256[] memory ids = new uint256[](2); ids[0] = gPayee; ids[1] = gPer;
        uint32[] memory ps = new uint32[](2); ps[0] = 0; ps[1] = 2000;

        // the wallet must be the consumer: predict its address
        address predicted = vm.computeCreateAddress(address(this), vm.getNonce(address(this)));
        uint256 pid = tw.createPolicy(predicted, 1e4, ids, ps);
        wallet = new GuardedWallet(tw, pid, owner, agent);
        assertEq(address(wallet), predicted);
        tw.setAllowed(pid, payee, true); // test contract is policy owner
        token.mint(address(wallet), 1000e6);
    }

    function test_agentPaysWithinPolicy() public {
        vm.prank(agent);
        assertTrue(wallet.pay(IERC20Min(address(token)), payee, 15e6));
        assertEq(token.balanceOf(payee), 15e6);
    }

    function test_blockedMovesNothing() public {
        vm.startPrank(agent);
        assertFalse(wallet.pay(IERC20Min(address(token)), payee, 25e6));        // over cap
        assertFalse(wallet.pay(IERC20Min(address(token)), attacker, 1e6));      // unknown payee
        vm.stopPrank();
        assertEq(token.balanceOf(payee), 0);
        assertEq(token.balanceOf(attacker), 0);
        assertEq(token.balanceOf(address(wallet)), 1000e6);
    }

    function test_onlyAgentCanPay() public {
        vm.prank(attacker);
        vm.expectRevert(GuardedWallet.NotAgent.selector);
        wallet.pay(IERC20Min(address(token)), payee, 1);
    }

    function test_ownerCanAlwaysRescue() public {
        vm.prank(owner);
        wallet.rescue(IERC20Min(address(token)), owner, 1000e6);
        assertEq(token.balanceOf(owner), 1000e6);
    }

    function test_nonOwnerCannotRescueOrSetAgent() public {
        vm.startPrank(attacker);
        vm.expectRevert(GuardedWallet.NotOwner.selector);
        wallet.rescue(IERC20Min(address(token)), attacker, 1);
        vm.expectRevert(GuardedWallet.NotOwner.selector);
        wallet.setAgent(attacker);
        vm.stopPrank();
    }
}
