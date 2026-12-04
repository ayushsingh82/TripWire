// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TapeLite} from "../src/TapeLite.sol";

interface IRealProc {
    function tapeout(bytes calldata nl, uint32 nIn, uint32 nOut) external payable returns (uint256);
    function nextId() external view returns (uint256);
    function TAPEOUT_FEE() external view returns (uint256);
    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory);
    function circuitInfo(uint256 id) external view returns (uint32, uint32, uint32, uint32);
}

interface ITransistorsP {
    function mint(uint256 id, uint256 amount) external payable;
    function mintPrice() external view returns (uint256);
    function protocolFee() external view returns (uint256);
}

/// Parity: the SAME netlist must give the SAME answer on the real TapeOut processor (mainnet fork) and TapeLite.
/// Run: forge test --match-contract TapeLiteParity   (needs network)
contract TapeLiteParityTest is Test {
    IRealProc constant REAL = IRealProc(0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355);
    ITransistorsP constant TR = ITransistorsP(0x8e71FC45ff47E5a7bA1ad2960793ebAdD2739D9e);

    TapeLite lite;
    uint256 realLte; uint256 realLt; uint256 realBit;
    uint256 liteLte; uint256 liteLt; uint256 liteBit;
    address author = makeAddr("author");

    function _nl(string memory f) internal view returns (bytes memory) {
        return vm.parseBytes(vm.trim(vm.readFile(string.concat("../circuits/out/", f, ".hex"))));
    }

    function _real(string memory f, uint32 nIn) internal returns (uint256 id) {
        bytes memory nl = _nl(f);
        uint256 gates = nl.length / 7;
        TR.mint{value: gates * TR.mintPrice() + TR.protocolFee()}(0, gates);
        id = REAL.nextId() + 1;
        REAL.tapeout{value: REAL.TAPEOUT_FEE()}(nl, nIn, 1);
    }

    function setUp() public {
        vm.createSelectFork("xlayer");
        vm.deal(author, 10 ether);
        lite = new TapeLite();
        vm.startPrank(author);
        realLte = _real("LTE32", 64);
        realLt = _real("LT32", 64);
        realBit = _real("BIT", 8);
        vm.stopPrank();
        liteLte = lite.tapeout(_nl("LTE32"), 64, 1);
        liteLt = lite.tapeout(_nl("LT32"), 64, 1);
        liteBit = lite.tapeout(_nl("BIT"), 8, 1);
    }

    function _in(uint32 a, uint32 b) internal pure returns (bytes memory r) {
        r = new bytes(8);
        for (uint256 i; i < 4; i++) { r[i] = bytes1(uint8(a >> (8 * i))); r[4 + i] = bytes1(uint8(b >> (8 * i))); }
    }

    function test_pinoutParity() public view {
        (uint32 a1, uint32 b1, uint32 c1, uint32 d1) = REAL.circuitInfo(realLte);
        (uint32 a2, uint32 b2, uint32 c2, uint32 d2) = lite.circuitInfo(liteLte);
        assertEq(a1, a2); assertEq(b1, b2); assertEq(c1, c2); assertEq(d1, d2);
    }

    /// forge-config: default.fuzz.runs = 40
    function testFuzz_parityLte(uint32 a, uint32 b) public view {
        assertEq(REAL.eval(realLte, _in(a, b)), lite.eval(liteLte, _in(a, b)));
        assertEq(REAL.eval(realLt, _in(a, b)), lite.eval(liteLt, _in(a, b)));
    }

    /// forge-config: default.fuzz.runs = 20
    function testFuzz_parityBit(uint8 x) public view {
        assertEq(REAL.eval(realBit, abi.encodePacked(x)), lite.eval(liteBit, abi.encodePacked(x)));
    }

    function test_parityEdges() public view {
        uint32[6] memory v = [uint32(0), 1, 0x7fffffff, 0x80000000, type(uint32).max - 1, type(uint32).max];
        for (uint256 i; i < 6; i++) for (uint256 j; j < 6; j++) {
            assertEq(REAL.eval(realLte, _in(v[i], v[j])), lite.eval(liteLte, _in(v[i], v[j])));
            assertEq(REAL.eval(realLt, _in(v[i], v[j])), lite.eval(liteLt, _in(v[i], v[j])));
        }
    }

    function test_gasComparison() public {
        uint256 g = gasleft();
        REAL.eval(realLte, _in(5, 7));
        uint256 gReal = g - gasleft();
        g = gasleft();
        lite.eval(liteLte, _in(5, 7));
        emit log_named_uint("real processor eval gas (LTE32)", gReal);
        emit log_named_uint("TapeLite eval gas (LTE32)", g - gasleft());
    }
}
