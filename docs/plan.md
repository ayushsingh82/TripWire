# Tripwire — Build Plan (status as of 2026-12-02)

Deadline: **Dec 7 2026 23:59 UTC**. Pitch: `pitch.md` · Design: `architecture.md` · Research: `tapeout-abi.md` · **What's left: `remaining.md`**

## Principles
- Core first (contracts → SDK → MCP), UI last.
- Anything TapeOut-specific sits behind `ITapeProcessor`.
- Verify against the real processor on an X Layer fork before spending real funds.

## Done

### P0 — Setup & research ✅
- [x] Next.js app, docs folder, Foundry project
- [x] TapeOut ABI researched (`eval(uint256,bytes)`, TAP-02 netlists, costs) — `tapeout-abi.md`. My first guess (`uint256` inputs) was wrong and was fixed.
- [x] Processor decision: reuse OrderGuard `0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355` (open `tapeout()` verified on a fork)

### P1 — Core contracts ✅
- [x] `Tripwire.sol`: guard registry, policies, `check()`, fee split (90% author / 10% protocol, cap 20%), `Decision`/`Checked` events, fail-closed on processor revert
- [x] Guards: DailyCap, PerPaymentCap, PayeeAllowlist, Breaker, SlippageBand
- [x] `registerGuard` checks `ownerOf` (circuit owner only) and `circuitInfo` (exact pinout)
- [x] Saturating 32-bit scaling (huge amounts can't wrap past a cap)
- [x] 17 unit tests incl. fuzz (`MockProcessor`)

### P2 — Circuits ✅
- [x] TS TAP-02 builder + simulator: `LTE32` (190 NAND), `LT32` (189), `BIT` (2) — 5 tests (5,000 random pairs each + edges)
- [x] Taped out and evaluated on an anvil fork of X Layer against the real OrderGuard (`circuits/script/fork-tapeout.sh`); cost ≈ 0.045 OKB total
- [x] `TripwireFork.t.sol`: 4 tests of the contract against the real processor; ≈ 1.62M gas per 4-guard check

### P3 — Integrations ✅
- [x] `GuardedWallet.sol` — enforcing agent wallet (5 tests): blocked payments move nothing, owner can always rescue
- [x] TS SDK (`sdk/`, viem): registerGuard, createPolicy, setAllowed, deposit, check, simulateCheck (free dry-run), getPolicy, getDecisions (100-block windows, uncached block number) — 5 e2e tests on a fork
- [x] MCP server (`mcp/`): `list_guards`, `get_policy`, `check_action`, `explain_decision` — 6 e2e tests over stdio
- [x] Deploy script `sdk/scripts/deploy.ts` (tape-out + deploy + register guards + writes `deployments/<name>.json`), run successfully on a fork

### P4 — Front end ✅ (hosting not done)
- [x] Landing page (`/`) copied from Evac's theme: animated hero, steps, guards, security, agents, compare, proof, FAQ, CTA
- [x] App (`/app`): load deployment, guards table, policy composer, allow payee, deposit fees, policy stats, decision log
- [x] Static export builds (~1 MB); screenshot-checked with headless Chrome

### P5 — Docs ✅ (submission not done)
- [x] README, architecture, pitch, demo script, TapeOut ABI notes

### P6 — Testnet track ✅ (see `testnet-plan.md`)
- [x] `TapeLite.sol` stand-in processor (testnet has no TapeOut) + 11 tests
- [x] Parity test vs the real processor on a mainnet fork (identical outputs)
- [x] Tripwire suite on TapeLite; deploy script knobs; SDK `xlayerTestnet`; `/app` network selector + TESTNET banner
- [x] `sdk/scripts/seed-demo.ts`: GuardedWallet + policy + scripted ALLOW/BLOCK scenarios (run on a testnet fork)
- [ ] Real testnet deploy (needs faucet OKB) — see `remaining.md`

### P6b — Testnet rehearsal + app polish ✅
- [x] `sdk/test/e2e-tapelite.test.ts`: plain local anvil (chain 1952, no network): deploy script → seed script → SDK reads/log, breaker open after 3 strikes, only the agent can `pay` — 6 tests
- [x] `/app` polish: fee-token decimals read from the token, "view transaction" explorer links, wrong-network warning (also on `chainChanged`)

### P7 — Hardening ✅
- [x] Invariant suite (`TripwireInvariant.t.sol`, 4 invariants over random check/deposit/withdraw/time-warp): fees conserved, per-payment cap never exceeded, daily spend within cap, protocol cut ≤ 20%
- [x] **Bug found and fixed by the invariants:** amounts were scaled with floor division, so a payment up to 1 unit (0.01) above a cap passed (20.008063 vs cap 20.00). Scaling now rounds UP; regression test added

## Test totals (all passing locally)
| Suite | Tests |
|---|---|
| circuits | 5 |
| contracts: Tripwire 18 · invariants 4 · GuardedWallet 5 · real-processor fork 4 · TapeLite 11 · Tripwire-on-TapeLite 4 · parity 5 | 51 |
| sdk e2e (real-processor fork 5 + TapeLite local 6) | 11 |
| mcp e2e | 6 |
| **Total** | **73** |

## Resolved questions
1. Processor ABI → `eval(uint256 id, bytes inputs) returns (bytes)`; inputs are LSB-first packed bits.
2. Fee/cost → tape-out ≈ 0.0013 OKB + 0.0001 OKB per gate (+0.00066 one-time); fees in USDT0 `0x779D…3736` (6 decimals).
3. Reuse a processor? → Yes, `tapeout()` is open to plain wallets.
4. Existing comparator? → None found; we built our own.
