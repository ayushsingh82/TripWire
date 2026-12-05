# Testnet-only plan (X Layer testnet, chain 1952)

Goal: run **every demo** (circuits, contracts, SDK, MCP, UI, video) on X Layer testnet, with no mainnet spend.
Status (2026-12-02): **T1–T4 DONE and tested; T5 rehearsed on a local fork of testnet; real testnet deploy needs a funded key.**

| Task | Status |
|---|---|
| T1 `TapeLite` stand-in processor | ✅ `contracts/src/TapeLite.sol`, 11 tests (fuzz vs reference math, malformed-netlist rejection) |
| T2 deploy script knobs | ✅ `DEPLOY_TAPELITE`, `PROCESSOR`, `CHAIN_ID`; writes `network` + `processorKind` into the deployment JSON |
| T3 config switch | ✅ SDK `xlayerTestnet`; `/app` network selector + visible TESTNET/TapeLite banner |
| T4 parity | ✅ `TapeLiteParity.t.sol` on a mainnet fork: same netlists give identical outputs on the real processor and TapeLite (fuzz + edges + pinout). Gas: real 481k vs TapeLite 617k per 190-NAND eval |
| T5 deploy + demo data | ✅ rehearsed on `anvil --fork-url testrpc` (chain 1952): TapeLite + 3 circuits + Tripwire + 5 guards + GuardedWallet + policy + scripted ALLOW/BLOCK run. ⏳ real testnet deploy needs OKB from the faucet |
| T6 video | ⏳ yours |

Also ✅: Tripwire policy suite re-run on TapeLite (`TripwireTapeLite.t.sol`, 4 tests), `sdk/scripts/seed-demo.ts` (GuardedWallet end-to-end through the SDK path).

## The one problem
TapeOut's contracts are **not on testnet** (checked 2026-12-02: no code at the OrderGuard processor, factory or transistors addresses on chain 1952, RPC `https://testrpc.xlayer.tech`). Tripwire needs a processor to evaluate circuits, so testnet needs a stand-in.

> ⚠ **Submission risk:** the rules require TapeOut circuits/contracts on X Layer and a processor address + circuit IDs. A stand-in is *not* TapeOut. Treat the testnet build as a full-fidelity demo/rehearsal, and either (a) get TapeOut's own testnet addresses from their Telegram (https://t.me/+-7ouB60aYig2MmM1), or (b) do the ~0.1 OKB mainnet deploy for the official submission. The plan below makes switching a one-variable change.

## What is reused unchanged ✅
| Piece | Why it works on testnet |
|---|---|
| `Tripwire.sol`, `GuardedWallet.sol` | Processor + fee token are constructor args |
| Circuits (`LTE32`, `LT32`, `BIT`) | Same TAP-02 netlists, same bytes |
| SDK, MCP server, UI | Only chain id / RPC / addresses change |
| Deploy script | Needs 3 env knobs (below) |

## What must be built

### T1 — `TapeLite` stand-in processor (contracts/src/TapeLite.sol) ~½ day
Mimics the real processor's ABI exactly so `ITapeProcessor` needs no change:
- `tapeout(bytes nl, uint32 nIn, uint32 nOut) payable returns (uint256 id)` — validates TAP-02 NAND records (`0x00` + two u24 refs to earlier signals), stores netlist, mints id = last+1, owner = `msg.sender`; no transistor token (optional small fee for realism)
- `eval(uint256 id, bytes inputs) view returns (bytes)` — checks `ceil(nIn/8)` bytes, unpacks LSB-first, runs NAND gates, returns last `nOut` signals packed
- `circuitInfo(id) → (nIn, nOut, nState, gateCount)`, `ownerOf(id)`, `nextId()`, `netlist(id)`
- LATCH/REF records: reject (Tripwire doesn't use them)
- Tests: same 5,000-pair randomized suite as `circuits/` but through the contract; gas for `eval` should be comparable (~500k for a 190-gate comparator) — measure and compare to the real processor's numbers in `tapeout-abi.md`

### T2 — Deploy script knobs (sdk/scripts/deploy.ts) ~1 h
- `PROCESSOR=0x…` (default: mainnet OrderGuard) — if `DEPLOY_TAPELITE=1`, deploy TapeLite first and use it
- `CHAIN_ID` / `RPC_URL` (testnet: 1952 / `https://testrpc.xlayer.tech`), `TRANSISTORS=none` to skip the mint step
- `MOCK_TOKEN=1` for the fee token (USDT0 isn't on testnet as far as I know — **verify**)
- Writes `deployments/testnet.json`; add `network: "testnet" | "mainnet"` and `processorKind: "tapelite" | "tapeout"` fields so nothing is mislabelled

### T3 — Config switch in SDK / MCP / UI ~1 h
- SDK: export a `xlayerTestnet` chain (id 1952, OKB native, testrpc URL, explorer) next to `xlayer`
- MCP: `CHAIN_ID` env already supported; document the testnet config in README
- UI: network selector (mainnet / testnet) on `/app`, deployment JSON loaded per network; show a visible **"TESTNET — TapeLite stand-in processor"** banner so the demo is not mistaken for mainnet TapeOut

### T4 — Fork parity test ~1 h
Run the same Tripwire test suite against (a) the real processor on a mainnet fork (already ✅) and (b) TapeLite locally, and assert identical decisions for a table of inputs. This is what makes "works on TapeLite" a meaningful claim about the real processor.

### T5 — Testnet deployment & demo data ~2 h
1. Get testnet OKB from the X Layer faucet (check OKX's X Layer docs/faucet page; **I haven't verified the faucet URL or limits**)
2. `DEPLOY_TAPELITE=1 MOCK_TOKEN=1 CHAIN_ID=1952 RPC_URL=https://testrpc.xlayer.tech PRIVATE_KEY=… TAPEOUT=1 NAME=testnet node sdk/scripts/deploy.ts`
3. Create demo policy + `GuardedWallet`, mint mock tokens, deposit fee balance
4. Run the scripted demo (allowed, over-cap, unknown payee, breaker) so the decision log has real testnet entries
5. Verify contracts on the testnet explorer if supported (**check**)

### T6 — Demo assets ~1 day (yours)
Record from the testnet UI + MCP with the banner visible; update `demo-script.md` to say "testnet" explicitly and show the TapeLite-vs-TapeOut note honestly.

## Mainnet switch (when/if you want it)
Same code, different env: `PROCESSOR` = OrderGuard `0x57F3…a355`, `CHAIN_ID=196`, `RPC_URL=https://rpc.xlayer.tech`, `TAPEOUT=1`, no `DEPLOY_TAPELITE`. Cost ≈ 0.1 OKB. Everything else (SDK, MCP, UI) just reads `deployments/mainnet.json`.

## Schedule (Dec 2 → Dec 7)
| Day | Work |
|---|---|
| Dec 3 | T1 TapeLite + tests; T2 script knobs |
| Dec 4 | T3 config switch; T4 parity test; T5 deploy + demo data |
| Dec 5 | Message TapeOut team re: testnet; polish UI banner; dry-run demo |
| Dec 6 | Record video (T6); fill submission |
| Dec 7 | Decide mainnet vs testnet submission by noon; submit |

## Decisions needed from you
1. Build TapeLite now? (Recommended: yes — it unblocks every testnet demo.)
2. Ask TapeOut's Telegram about a testnet deployment? (Free, could remove the stand-in entirely.)
3. For the official submission: accept the stand-in risk, or do the small mainnet deploy?

## Open facts to verify
- Testnet faucet URL/limits; testnet explorer and verification support
- Whether USDT0 or any stable token exists on testnet (else MockToken)
- Whether TapeOut maintains a testnet deployment at all
