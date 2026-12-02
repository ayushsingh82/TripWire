# TapeOut processor ABI & tape-out flow (researched 2026-12-02)

Sources: fusebox repo (`ITapeout.sol`, `FuseboxWallet.sol`, `FuseRegistry.sol`, `circuits/src/tap02.ts`, ARCHITECTURE.md), tapeout-forge README + superseded TAPEOUT-DRYRUN.md. **Third-party, not verified on-chain by me.** tapeout.net/docs has no content; TapeKit GUIDE.md is only about BNB-chain website hosting.

## Processor ABI (X Layer, chain 196)
```solidity
function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory);          // reverts "has latch: use step" if nState>0
function step(uint256 id, bytes calldata state, bytes calldata inputs) external view returns (bytes memory newState, bytes memory outputs);
function circuitInfo(uint256 id) external view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount);
function netlist(uint256 id) external view returns (bytes memory);
function ownerOf(uint256 id) external view returns (address);   // circuits are ERC-721 on the processor
function nextId() external view returns (uint256);
function TAPEOUT_FEE() external view returns (uint256);
function tapeout(bytes calldata nl, uint32 nIn, uint32 nOut) external payable returns (uint256);  // emits TapedOut(id, author, gateCount, nState)
```
- **Input packing (TAP-02 §5):** bit i → bit (i mod 8) of byte floor(i/8), LSB first; exactly `ceil(nIn/8)` bytes. Outputs `ceil(nOut/8)` bytes. Wrong length ⇒ treated as FAILED by fusebox.
- Fusebox calls with staticcall, 2,000,000 gas, ≤1024 returned bytes.
- Smoke test: `cast call 0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355 "eval(uint256,bytes)(bytes)" 21 0x01 --rpc-url https://rpc.xlayer.tech` → `0x00` (circuit 21, 2 inputs).

## Netlist format TAP-02
- Signals: 0 = const0, 1 = const1, 2..(1+nIn) = inputs; each element appends the next signal. **Outputs = last nOut signals.**
- `NAND`: `0x00` + two u24 BE refs (7 bytes), refs must point to earlier signals.
- `LATCH`: `0x01` + u24 D-ref (4 bytes); may reference later signals.
- `REF`: `0x02` + 20B processor + 8B id + u8 ni + u8 no + ni×u24 (cross-circuit reference; fusebox registry rejects it).
- Reference sizes: Repeat Guard = 2 in / 2 NAND; Daily Cap = 24 in / 108 NAND / 756 B. 8-bit `x<=y` comparator ≈ 37 NAND (5/bit, 2 for bit0) ⇒ 32-bit ≈ 150 NAND.

## Tape-out cost (⚠ from a SUPERSEDED doc — re-measure on a fork)
1. Buy ≥ gateCount transistors: `transistors.mint(id, amount)` payable (ERC-1155; id0 = NAND, id1 = LATCH). Transistors contract `0x8e71FC45ff47E5a7bA1ad2960793ebAdD2739D9e`; mintPrice ≈ 0.0001 OKB each; one-time protocolFee ≈ 0.00066 OKB.
2. `processor.tapeout(nl, nIn, nOut)` with `msg.value = TAPEOUT_FEE` (≈ 0.0013 OKB).
- ⇒ A ~150-NAND comparator ≈ **0.0013 + 150×0.0001 + 0.00066 ≈ 0.017 OKB**; three circuits ≈ 0.05 OKB. Cheap. Need OKB on X Layer for gas too.

## Addresses (X Layer 196, from fusebox docs)
| Thing | Address |
|---|---|
| Processor "OrderGuard" | `0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355` |
| Processor factory | `0x1f09DAeFA827f02CBb40967cc91b259763760761` |
| Transistors (ERC-1155) | `0x8e71FC45ff47E5a7bA1ad2960793ebAdD2739D9e` |
| USDT0 (6 dec) | `0x779Ded0c9e1022225f8E0630b35a9b54bE713736` |
| Other processor (id 65 in forge examples) | `0x87BFCa3494Aa228fF589ab9B642143A5e8c8F9a6` |
| ForgeRegistry v2 | `0xD304F09ba30c41196a6a3C66EBb117184306A06F` |

## Implications for Tripwire
- ✅ **No need to deploy own processor** — mint circuits on an existing one (FAQ allows it). Must still confirm that arbitrary EOAs can `tapeout` on OrderGuard (dry-run doc says 4 plain EOAs minted fine).
- ✅ Ownership check on-chain: `processor.ownerOf(id)` — `registerGuard` now enforces it.
- ✅ Pinout check on-chain: `circuitInfo` — `registerGuard` requires 64-in/1-out/0-state (numeric) or 8-in (allowlist).
- Our assumed ABI was wrong (`uint256`→`bytes`); fixed in `ITapeProcessor.sol` and mocks, 17 tests pass.
- No standalone comparator found → we build `LTE32`, `LT32`, `BIT` ourselves (TS netlist builder + simulator, then tape out).
- Fee token for Tripwire fees: USDT0.
- Competitor note: Fusebox already does 90/10 per-eval fee split and agent-wallet fuses with its own registry; Tripwire must differentiate on generic/composable guards + SDK/MCP + swap guard.

## Still unknown
- Current `docs/COSTS.md` numbers; whether `tapeout()` is open to anyone on OrderGuard; real `eval` gas for a 150-NAND circuit; tapeout.net docs.

## ✅ Verified on an anvil fork of X Layer mainnet (2026-12-02)
Script: `circuits/script/fork-tapeout.sh` (fresh throwaway key; no real funds). Results:
- `tapeout()` on OrderGuard is **open to a plain EOA**. Anvil's default key has code on mainnet ⇒ ERC1155 `InvalidReceiver`; use a fresh key.
- `nextId()` returns the **last used** id; a new circuit gets `nextId()+1` (read the `TapedOut` event in production).
- Actual cost matches docs: `LTE32` (190 NAND) ≈ 0.01966 OKB, `LT32` (189) ≈ 0.01956 OKB, `BIT` (2) ≈ 0.00086 OKB + 0.0013 OKB tape-out fee each ≈ **0.045 OKB total** (+ gas).
- Tape-out gas: LTE32 ≈ 756k, LT32 ≈ 737k, BIT ≈ 207k.
- `eval` gas: ≈ **500k** per 32-bit comparator ⇒ a 4-guard policy ≈ 2M gas per `check`. Fine on X Layer but keep policies short.
- Results correct on-chain: LTE32 (5,7)=1 (7,7)=1 (8,7)=0; LT32 (5,7)=1 (7,7)=0 (8,7)=0; BIT 0x01=1, 0xfe=0.
- `circuitInfo` returns `(nIn,nOut,nState,gateCount)` = (64,1,0,190/189) and (8,1,0,2), matching `registerGuard`'s pinout check.

## ✅ Tripwire contract vs REAL processor on X Layer fork
`contracts/test/TripwireFork.t.sol` (`forge test --match-contract TripwireFork`, needs network): tapes out the 3 circuits in `setUp`, registers guards, runs a 4-guard policy (allowlist + per-payment cap + daily cap + breaker). All allow/deny, daily-rollover and breaker scenarios pass with the real circuits. **Gas for a 4-guard `check` (all allow) ≈ 1.62M.** Total suite: 17 unit + 4 fork = 21 passing.
