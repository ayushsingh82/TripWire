// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice TapeOut processor ABI, verified from fusebox's ITapeout.sol (X Layer, chain 196).
/// Inputs: TAP-02 packed bits — bit i lives in bit (i % 8) of byte (i / 8), LSB first;
/// exactly ceil(nIn/8) bytes. Outputs: ceil(nOut/8) bytes. Circuit NFTs are ERC-721 on the processor.
interface ITapeProcessor {
    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory);
    function ownerOf(uint256 id) external view returns (address);
    function circuitInfo(uint256 id) external view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount);
}
