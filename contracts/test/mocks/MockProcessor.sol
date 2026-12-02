// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ITapeProcessor} from "../../src/ITapeProcessor.sol";

/// Emulates TapeOut processor ABI + the three circuits Tripwire needs.
/// circuitId % 3: 0 = LTE32 (a<=b, 64 in), 1 = LT32 (a<b, 64 in), 2 = BIT (bit0, 8 in). 1 output bit.
/// eval reverts for ids >= 100 (fail-closed tests).
contract MockProcessor is ITapeProcessor {
    mapping(uint256 => address) public owners;

    function setOwner(uint256 id, address o) external { owners[id] = o; }
    function ownerOf(uint256 id) external view returns (address) { return owners[id]; }

    function circuitInfo(uint256 id) external pure returns (uint32, uint32, uint32, uint32) {
        return (id % 3 == 2 ? 8 : 64, 1, 0, 100);
    }

    function eval(uint256 id, bytes calldata inputs) external pure returns (bytes memory) {
        require(id < 100, "bad circuit");
        uint256 t = id % 3;
        bytes memory out = new bytes(1);
        if (t == 2) {
            require(inputs.length == 1, "len");
            out[0] = bytes1(uint8(inputs[0]) & 1);
            return out;
        }
        require(inputs.length == 8, "len");
        uint256 a; uint256 b;
        for (uint256 i; i < 4; i++) {
            a |= uint256(uint8(inputs[i])) << (8 * i);
            b |= uint256(uint8(inputs[4 + i])) << (8 * i);
        }
        bool r = t == 0 ? a <= b : a < b;
        out[0] = r ? bytes1(0x01) : bytes1(0x00);
        return out;
    }
}
