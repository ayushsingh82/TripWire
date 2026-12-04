// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Tripwire, ITapeProcessor, IERC20Min} from "../src/Tripwire.sol";
import {MockProcessor} from "./mocks/MockProcessor.sol";
import {MockToken} from "./mocks/MockToken.sol";

contract TripwireTest is Test {
    Tripwire tw;
    MockProcessor proc;
    MockToken token;
    address protocol = address(0xB0B);
    address author = address(0xA11CE);
    address owner = address(0x0A);
    address agent = address(0xA6);
    address payee = address(0xBEEF);

    uint256 constant LTE = 0; // circuitId % 3 == 0
    uint256 constant LT = 1;
    uint256 constant BIT = 2;
    uint64 constant UNIT = 1e4; // 0.01 USDT (6 decimals)

    uint256 gDaily; uint256 gPer; uint256 gPayee; uint256 gBreaker; uint256 gSlip;
    uint256 pid;

    function setUp() public {
        token = new MockToken();
        proc = new MockProcessor();
        tw = new Tripwire(ITapeProcessor(address(proc)), IERC20Min(address(token)), protocol);

        uint256[6] memory cids = [LTE, uint256(3), BIT, LT, uint256(6), uint256(99)];
        for (uint256 i; i < 6; i++) proc.setOwner(cids[i], author);
        proc.setOwner(98, author);
        vm.startPrank(author);
        gDaily = tw.registerGuard(LTE, Tripwire.Kind.DailyCap, 100);
        gPer = tw.registerGuard(3, Tripwire.Kind.PerPaymentCap, 100);
        gPayee = tw.registerGuard(BIT, Tripwire.Kind.PayeeAllowlist, 100);
        gBreaker = tw.registerGuard(LT, Tripwire.Kind.Breaker, 100);
        gSlip = tw.registerGuard(6, Tripwire.Kind.SlippageBand, 100);
        vm.stopPrank();

        uint256[] memory ids = new uint256[](4);
        uint32[] memory ps = new uint32[](4);
        ids[0] = gPayee;  ps[0] = 0;
        ids[1] = gPer;    ps[1] = 2000;  // 20.00 per payment
        ids[2] = gDaily;  ps[2] = 5000;  // 50.00 per day
        ids[3] = gBreaker; ps[3] = 3;    // 3 strikes and out

        vm.startPrank(owner);
        pid = tw.createPolicy(agent, UNIT, ids, ps);
        tw.setAllowed(pid, payee, true);
        token.mint(owner, 1_000_000);
        token.approve(address(tw), type(uint256).max);
        tw.deposit(pid, 1_000_000);
        vm.stopPrank();
    }

    function _act(uint256 amount) internal pure returns (Tripwire.Action memory) {
        return Tripwire.Action(address(0), amount, 0, 0);
    }

    function _pay(address to, uint256 amount) internal returns (bool) {
        vm.prank(agent);
        return tw.check(pid, Tripwire.Action(to, amount, 0, 0));
    }

    function test_allowsNormalPayment() public {
        assertTrue(_pay(payee, 10e6));
    }

    function test_deniesUnknownPayee() public {
        assertFalse(_pay(address(0xDEAD), 1e6));
    }

    function test_deniesOverPerPaymentCap() public {
        assertFalse(_pay(payee, 21e6));
        assertTrue(_pay(payee, 20e6));
    }

    function test_dailyCapAccumulatesAndResets() public {
        assertTrue(_pay(payee, 20e6));
        assertTrue(_pay(payee, 20e6));
        assertFalse(_pay(payee, 11e6)); // 51 > 50
        assertTrue(_pay(payee, 10e6));  // exactly 50
        vm.warp(block.timestamp + 1 days);
        assertTrue(_pay(payee, 20e6));
    }

    function test_deniedPaymentDoesNotCountTowardSpend() public {
        assertFalse(_pay(address(0xDEAD), 20e6));
        (, , , , uint256 spent, , , ) = tw.getPolicy(pid);
        assertEq(spent, 0);
    }

    function test_breakerTripsAfterThreeStrikes() public {
        for (uint256 i; i < 3; i++) assertFalse(_pay(address(0xDEAD), 1e6));
        assertFalse(_pay(payee, 1e6)); // would be fine, but breaker is open
    }

    function test_hugeAmountSaturatesNotWraps() public {
        assertFalse(_pay(payee, type(uint256).max / 2));
    }

    function test_onlyConsumerOrOwnerCanCheck() public {
        vm.prank(address(0x666));
        vm.expectRevert(Tripwire.NotConsumer.selector);
        tw.check(pid, _act(1));
    }

    function test_failsClosedWhenCircuitReverts() public {
        proc.setOwner(102, author);
        vm.prank(author);
        uint256 bad = tw.registerGuard(102, Tripwire.Kind.PerPaymentCap, 0); // mock reverts for id>=100
        uint256[] memory ids = new uint256[](1); ids[0] = bad;
        uint32[] memory ps = new uint32[](1); ps[0] = type(uint32).max;
        vm.prank(owner);
        uint256 p2 = tw.createPolicy(agent, UNIT, ids, ps);
        vm.prank(agent);
        assertFalse(tw.check(p2, Tripwire.Action(payee, 1, 0, 0)));
    }

    function test_feesSplitAuthorAndProtocol() public {
        _pay(payee, 1e6); // 4 guards x 100 = 400
        assertEq(tw.earnings(protocol), 40);
        assertEq(tw.earnings(author), 360);
        vm.prank(author);
        tw.withdraw();
        assertEq(token.balanceOf(author), 360);
    }

    function test_denyShortCircuitsAndChargesOnlyEvaluated() public {
        _pay(address(0xDEAD), 1e6); // payee guard fails first => 1 guard charged
        assertEq(tw.earnings(protocol) + tw.earnings(author), 100);
    }

    function test_lowBalanceStillEvaluates() public {
        uint256[] memory ids = new uint256[](1); ids[0] = gPer;
        uint32[] memory ps = new uint32[](1); ps[0] = 100;
        vm.prank(owner);
        uint256 p2 = tw.createPolicy(agent, UNIT, ids, ps); // zero balance
        vm.prank(agent);
        assertTrue(tw.check(p2, Tripwire.Action(payee, 1e4, 0, 0)));
    }

    function test_slippageGuard() public {
        uint256[] memory ids = new uint256[](1); ids[0] = gSlip;
        uint32[] memory ps = new uint32[](1); ps[0] = 100; // 1%
        vm.prank(owner);
        uint256 p2 = tw.createPolicy(agent, UNIT, ids, ps);
        vm.startPrank(agent);
        assertTrue(tw.check(p2, Tripwire.Action(payee, 1, 1000, 995)));   // 0.5%
        assertFalse(tw.check(p2, Tripwire.Action(payee, 1, 1000, 980)));  // 2%
        assertFalse(tw.check(p2, Tripwire.Action(payee, 1, 0, 0)));        // invalid quote
        vm.stopPrank();
    }

    function testFuzz_neverAllowsAbovePerPaymentCap(uint256 amount) public {
        amount = bound(amount, 21e6, type(uint256).max);
        assertFalse(_pay(payee, amount));
    }

    function test_capRoundsUpSoSubUnitOverageIsBlocked() public {
        assertTrue(_pay(payee, 20e6));          // exactly the cap
        vm.warp(block.timestamp + 1 days);
        assertFalse(_pay(payee, 20e6 + 1));     // 1 base unit over the cap must fail (was passing when scaling rounded down)
        vm.warp(block.timestamp + 1 days);
        assertFalse(_pay(payee, 20e6 + 9_999)); // still within the same scaled unit, still over
        vm.warp(block.timestamp + 1 days);
        assertTrue(_pay(payee, 19_990_001));    // 19.990001 rounds up to 1999.0001 -> 2000 units, within cap
    }

    function test_registerRequiresCircuitOwner() public {
        vm.prank(address(0x999));
        vm.expectRevert(Tripwire.NotCircuitOwner.selector);
        tw.registerGuard(LTE, Tripwire.Kind.DailyCap, 1);
    }

    function test_registerRejectsWrongPinout() public {
        vm.prank(author);
        vm.expectRevert(Tripwire.BadPinout.selector);
        tw.registerGuard(BIT, Tripwire.Kind.DailyCap, 1); // BIT circuit has 8 inputs, DailyCap needs 64
    }

    function test_protocolBpsCapped() public {
        vm.prank(protocol);
        vm.expectRevert(Tripwire.FeeTooHigh.selector);
        tw.setProtocolBps(2001);
    }
}
