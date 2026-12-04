// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title TapeLite
/// @notice TESTNET STAND-IN for the TapeOut processor. It is NOT TapeOut. It mimics the ABI Tripwire uses
///         (tapeout / eval / circuitInfo / ownerOf / nextId / netlist) and runs the same TAP-02 NAND netlists,
///         so circuits taped out here are byte-identical to the ones taped out on the real processor.
///         Supports NAND records only (0x00 + two u24 refs to earlier signals). No LATCH, no REF.
///
/// Signals: 0 = const0, 1 = const1, 2..(1+nIn) = inputs, then one signal per gate. Outputs = last nOut signals.
/// Inputs/outputs are packed LSB-first: bit i = bit (i % 8) of byte (i / 8); exactly ceil(n/8) bytes.
contract TapeLite {
    struct Circuit {
        address owner;
        uint32 nIn;
        uint32 nOut;
        uint32 gates;
        bytes netlist;
    }

    uint256 public constant MAX_GATES = 512;
    uint256 public constant TAPEOUT_FEE = 0; // parity with the real processor's getter; free here
    uint256 public nextId; // like the real processor: the LAST used id (new circuit = nextId + 1)

    mapping(uint256 => Circuit) private circuits;

    event TapedOut(uint256 indexed circuitId, address indexed author, uint32 gateCount, uint32 nState);
    event Transfer(address indexed from, address indexed to, uint256 indexed id);

    error BadNetlist();
    error BadPinout();
    error UnknownCircuit();
    error BadInputLength();
    error NotOwner();

    function tapeout(bytes calldata nl, uint32 nIn, uint32 nOut) external payable returns (uint256 id) {
        if (nl.length == 0 || nl.length % 7 != 0) revert BadNetlist();
        uint256 gates = nl.length / 7;
        if (gates > MAX_GATES) revert BadNetlist();
        if (nOut == 0 || nOut > 2 + uint256(nIn) + gates) revert BadPinout();
        for (uint256 g; g < gates; g++) {
            uint256 o = g * 7;
            if (uint8(nl[o]) != 0x00) revert BadNetlist(); // NAND only
            uint256 a = (uint256(uint8(nl[o + 1])) << 16) | (uint256(uint8(nl[o + 2])) << 8) | uint8(nl[o + 3]);
            uint256 b = (uint256(uint8(nl[o + 4])) << 16) | (uint256(uint8(nl[o + 5])) << 8) | uint8(nl[o + 6]);
            uint256 self = 2 + uint256(nIn) + g;
            if (a >= self || b >= self) revert BadNetlist(); // refs must point to earlier signals
        }
        id = ++nextId;
        circuits[id] = Circuit(msg.sender, nIn, nOut, uint32(gates), nl);
        emit TapedOut(id, msg.sender, uint32(gates), 0);
        emit Transfer(address(0), msg.sender, id);
    }

    function ownerOf(uint256 id) external view returns (address o) {
        o = circuits[id].owner;
        if (o == address(0)) revert UnknownCircuit();
    }

    function transferFrom(address from, address to, uint256 id) external {
        Circuit storage c = circuits[id];
        if (c.owner != from || msg.sender != from) revert NotOwner();
        c.owner = to;
        emit Transfer(from, to, id);
    }

    function circuitInfo(uint256 id) external view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount) {
        Circuit storage c = circuits[id];
        if (c.owner == address(0)) revert UnknownCircuit();
        return (c.nIn, c.nOut, 0, c.gates);
    }

    function netlist(uint256 id) external view returns (bytes memory) {
        if (circuits[id].owner == address(0)) revert UnknownCircuit();
        return circuits[id].netlist;
    }

    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory out) {
        Circuit storage c = circuits[id];
        if (c.owner == address(0)) revert UnknownCircuit();
        uint256 nIn = c.nIn;
        if (inputs.length != (nIn + 7) / 8) revert BadInputLength();

        bytes memory nl = c.netlist;
        uint256 gates = c.gates;
        uint256 total = 2 + nIn + gates;
        bytes memory sig = new bytes(total);
        sig[1] = 0x01;
        for (uint256 i; i < nIn; i++) {
            sig[2 + i] = bytes1((uint8(inputs[i >> 3]) >> (i & 7)) & 1);
        }
        for (uint256 g; g < gates; g++) {
            uint256 o = g * 7;
            uint256 a = (uint256(uint8(nl[o + 1])) << 16) | (uint256(uint8(nl[o + 2])) << 8) | uint8(nl[o + 3]);
            uint256 b = (uint256(uint8(nl[o + 4])) << 16) | (uint256(uint8(nl[o + 5])) << 8) | uint8(nl[o + 6]);
            sig[2 + nIn + g] = (sig[a] & sig[b]) == 0x01 ? bytes1(0x00) : bytes1(0x01);
        }
        uint256 nOut = c.nOut;
        out = new bytes((nOut + 7) / 8);
        for (uint256 j; j < nOut; j++) {
            if (sig[total - nOut + j] == 0x01) out[j >> 3] = bytes1(uint8(out[j >> 3]) | uint8(1 << (j & 7)));
        }
    }
}
