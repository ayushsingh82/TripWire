// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Tripwire, ITapeProcessor, IERC20Min} from "../src/Tripwire.sol";
import {MockToken} from "./mocks/MockToken.sol";
import {TapeLite} from "../src/TapeLite.sol";

/// Same scenarios as TripwireFork.t.sol, but on the TapeLite stand-in (no network). Testnet rehearsal.
contract TripwireTapeLiteTest is Test {
    TapeLite PROC;

    address author = makeAddr("author");
    address owner = makeAddr("owner");
    address agent = makeAddr("agent");
    address payee = makeAddr("payee");
    address protocol = makeAddr("protocol");

    Tripwire tw;
    MockToken token;
    uint256 pid;
    uint256 lte; uint256 lt; uint256 bit_;

    function _tapeout(string memory file, uint32 nIn, uint32 gates) internal returns (uint256 id) {
        bytes memory nl = vm.parseBytes(vm.trim(vm.readFile(string.concat("../circuits/out/", file, ".hex"))));
        assertEq(nl.length, uint256(gates) * 7, "netlist size");
        id = PROC.tapeout(nl, nIn, 1);
        assertEq(PROC.ownerOf(id), author);
    }

    function setUp() public {
        PROC = new TapeLite();
        vm.startPrank(author);
        lte = _tapeout("LTE32", 64, 190);
        lt = _tapeout("LT32", 64, 189);
        bit_ = _tapeout("BIT", 8, 2);
        vm.stopPrank();

        token = new MockToken();
        tw = new Tripwire(ITapeProcessor(address(PROC)), IERC20Min(address(token)), protocol);

        vm.startPrank(author);
        uint256 gPayee = tw.registerGuard(bit_, Tripwire.Kind.PayeeAllowlist, 100);
        uint256 gPer = tw.registerGuard(lte, Tripwire.Kind.PerPaymentCap, 100);
        uint256 gDaily = tw.registerGuard(lte, Tripwire.Kind.DailyCap, 100);
        uint256 gBreaker = tw.registerGuard(lt, Tripwire.Kind.Breaker, 100);
        vm.stopPrank();

        uint256[] memory ids = new uint256[](4);
        uint32[] memory ps = new uint32[](4);
        ids[0] = gPayee;   ps[0] = 0;
        ids[1] = gPer;     ps[1] = 2000; // 20.00 USDT per payment (unit 0.01)
        ids[2] = gDaily;   ps[2] = 5000; // 50.00 per day
        ids[3] = gBreaker; ps[3] = 3;

        vm.startPrank(owner);
        pid = tw.createPolicy(agent, 1e4, ids, ps);
        tw.setAllowed(pid, payee, true);
        token.mint(owner, 1e9);
        token.approve(address(tw), type(uint256).max);
        tw.deposit(pid, 1e9);
        vm.stopPrank();
    }

    function _pay(address to, uint256 amount) internal returns (bool) {
        vm.prank(agent);
        return tw.check(pid, Tripwire.Action(to, amount, 0, 0));
    }

    function test_lite_allowAndDenyWithRealCircuits() public {
        // strikes accumulate on every deny; use a policy with a lenient breaker so only caps/allowlist are exercised
        uint256[] memory ids; uint32[] memory ps;
        (, , , , , , ids, ps) = tw.getPolicy(pid);
        ps[3] = 100;
        vm.prank(owner);
        pid = tw.createPolicy(agent, 1e4, ids, ps);
        vm.startPrank(owner);
        tw.setAllowed(pid, payee, true);
        token.mint(owner, 1e8);
        tw.deposit(pid, 1e8);
        vm.stopPrank();
        assertTrue(_pay(payee, 10e6));
        assertFalse(_pay(payee, 21e6));          // per-payment cap
        assertFalse(_pay(address(0xDEAD), 1e6)); // not on allowlist
        assertTrue(_pay(payee, 20e6));           // 10 + 20 = 30
        assertFalse(_pay(payee, 21e6));          // over per-payment (and would exceed day 50)
        assertTrue(_pay(payee, 20e6));           // 50 total, exactly the cap
        assertFalse(_pay(payee, 1e4));           // 0.01 over daily cap
    }

    function test_lite_dailyResetsAndBreakerTrips() public {
        assertTrue(_pay(payee, 20e6));
        assertTrue(_pay(payee, 20e6));
        assertFalse(_pay(payee, 11e6));          // strike 1 (daily)
        vm.warp(block.timestamp + 1 days);
        assertTrue(_pay(payee, 20e6));           // new day
        for (uint256 i; i < 2; i++) assertFalse(_pay(address(0xDEAD), 1e6)); // strikes 2,3
        assertFalse(_pay(payee, 1e6));           // breaker (strikes 3 !< 3)
    }

    function test_lite_gasPerCheck() public {
        vm.prank(agent);
        uint256 g = gasleft();
        tw.check(pid, Tripwire.Action(payee, 1e6, 0, 0));
        emit log_named_uint("gas for 4-guard check (all allow)", g - gasleft());
    }

    function test_lite_cannotRegisterCircuitYouDontOwn() public {
        vm.prank(owner);
        vm.expectRevert(Tripwire.NotCircuitOwner.selector);
        tw.registerGuard(lte, Tripwire.Kind.DailyCap, 1);
    }
}
