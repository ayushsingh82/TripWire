// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TapeLite} from "../src/TapeLite.sol";

contract TapeLiteTest is Test {
    TapeLite tl;
    uint256 lte; uint256 lt; uint256 bit_;

    function _nl(string memory f) internal view returns (bytes memory) {
        return vm.parseBytes(vm.trim(vm.readFile(string.concat("../circuits/out/", f, ".hex"))));
    }

    function setUp() public {
        tl = new TapeLite();
        lte = tl.tapeout(_nl("LTE32"), 64, 1);
        lt = tl.tapeout(_nl("LT32"), 64, 1);
        bit_ = tl.tapeout(_nl("BIT"), 8, 1);
    }

    function _in(uint32 a, uint32 b) internal pure returns (bytes memory r) {
        r = new bytes(8);
        for (uint256 i; i < 4; i++) { r[i] = bytes1(uint8(a >> (8 * i))); r[4 + i] = bytes1(uint8(b >> (8 * i))); }
    }

    function test_idsAndInfo() public view {
        assertEq(lte, 1); assertEq(lt, 2); assertEq(bit_, 3);
        assertEq(tl.nextId(), 3);
        (uint32 nIn, uint32 nOut, uint32 nState, uint32 gates) = tl.circuitInfo(lte);
        assertEq(nIn, 64); assertEq(nOut, 1); assertEq(nState, 0); assertEq(gates, 190);
        (, , , gates) = tl.circuitInfo(lt);
        assertEq(gates, 189);
        (nIn, , , gates) = tl.circuitInfo(bit_);
        assertEq(nIn, 8); assertEq(gates, 2);
        assertEq(tl.ownerOf(lte), address(this));
    }

    function testFuzz_lte32(uint32 a, uint32 b) public view {
        assertEq(uint8(tl.eval(lte, _in(a, b))[0]) & 1, a <= b ? 1 : 0);
    }

    function testFuzz_lt32(uint32 a, uint32 b) public view {
        assertEq(uint8(tl.eval(lt, _in(a, b))[0]) & 1, a < b ? 1 : 0);
    }

    function test_edges() public view {
        uint32[8] memory v = [uint32(0), 1, 2, 255, 0x7fffffff, 0x80000000, type(uint32).max - 1, type(uint32).max];
        for (uint256 i; i < 8; i++) for (uint256 j; j < 8; j++) {
            assertEq(uint8(tl.eval(lte, _in(v[i], v[j]))[0]), v[i] <= v[j] ? 1 : 0);
            assertEq(uint8(tl.eval(lt, _in(v[i], v[j]))[0]), v[i] < v[j] ? 1 : 0);
        }
    }

    function testFuzz_bit(uint8 x) public view {
        assertEq(uint8(tl.eval(bit_, abi.encodePacked(x))[0]), x & 1);
    }

    function test_evalGas() public {
        uint256 g = gasleft();
        tl.eval(lte, _in(5, 7));
        emit log_named_uint("TapeLite eval gas (LTE32, 190 NAND)", g - gasleft());
    }

    function test_wrongInputLengthReverts() public {
        vm.expectRevert(TapeLite.BadInputLength.selector);
        tl.eval(lte, hex"0102");
    }

    function test_unknownCircuitReverts() public {
        vm.expectRevert(TapeLite.UnknownCircuit.selector);
        tl.eval(99, hex"00");
        vm.expectRevert(TapeLite.UnknownCircuit.selector);
        tl.ownerOf(99);
    }

    function test_rejectsMalformedNetlists() public {
        // not a multiple of 7
        vm.expectRevert(TapeLite.BadNetlist.selector);
        tl.tapeout(hex"0000000200", 2, 1);
        // LATCH record rejected
        vm.expectRevert(TapeLite.BadNetlist.selector);
        tl.tapeout(hex"01000002000000", 2, 1);
        // forward reference (gate 0 = signal 4 for nIn=2, ref to signal 4 is itself)
        vm.expectRevert(TapeLite.BadNetlist.selector);
        tl.tapeout(hex"00000004000002", 2, 1);
        // empty
        vm.expectRevert(TapeLite.BadNetlist.selector);
        tl.tapeout(hex"", 2, 1);
        // nOut = 0
        vm.expectRevert(TapeLite.BadPinout.selector);
        tl.tapeout(hex"00000002000003", 2, 0);
    }

    function test_validTinyNandWorks() public {
        // out = NAND(in0, in1): signals 2,3 are inputs -> refs 2,3
        uint256 id = tl.tapeout(hex"00000002000003", 2, 1);
        assertEq(uint8(tl.eval(id, hex"00")[0]), 1);
        assertEq(uint8(tl.eval(id, hex"01")[0]), 1);
        assertEq(uint8(tl.eval(id, hex"03")[0]), 0);
    }

    function test_transfer() public {
        tl.transferFrom(address(this), address(0xBEEF), lte);
        assertEq(tl.ownerOf(lte), address(0xBEEF));
        vm.expectRevert(TapeLite.NotOwner.selector);
        tl.transferFrom(address(this), address(1), lte);
    }
}
