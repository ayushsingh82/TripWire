# Tripwire — onchain guardrails for AI agents & swaps

X Layer × TapeOut ("TapeOut Accelerate" hackathon). A TapeOut **circuit** (NAND logic, minted as an NFT) decides whether an
agent's payment is allowed. Rules are immutable and public; circuit authors earn a fee per check.

```
agent ──MCP/SDK──▶ Tripwire.check(policy, action) ──▶ TapeOut processor.eval(circuit) ──▶ allow/deny + Decision event
                         │                                                                   │
              GuardedWallet (enforces)                                           fee: 90% author / 10% protocol
```

## What's in here
| Path | What | Tests |
|---|---|---|
| `contracts/` | `Tripwire`, `GuardedWallet`, `TapeLite` (testnet stand-in processor) | 51 Foundry incl. 4 invariants and 4 on a mainnet fork against the **real** processor and 5 parity tests (real processor vs TapeLite) |
| `circuits/` | TAP-02 NAND builder + simulator: `LTE32`, `LT32`, `BIT`; fork tape-out script | 5 |
| `sdk/` | viem SDK + `scripts/deploy.ts` + `scripts/seed-demo.ts` | 11 e2e (5 on a mainnet fork with the real processor, 6 on a local TapeLite chain) |
| `mcp/` | MCP server: `list_guards`, `get_policy`, `check_action`, `explain_decision` | 6 e2e over stdio |
| `app/` | Next.js static site in the Evac theme: landing page at `/`, working app (guards, policy composer, decision log) at `/app` | build passes, screenshot-checked |
| `docs/` | plan, architecture, pitch, TapeOut ABI research | |

## Guards → circuits
Only three circuits are needed (numbers scaled to 32 bits by the contract, compared by NAND logic):
`LTE32` (DailyCap, PerPaymentCap, SlippageBand), `LT32` (Breaker), `BIT` (PayeeAllowlist).
Real processor: OrderGuard `0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355` on X Layer (196). Tape-out ≈ 0.045 OKB for all three.
Gas: ≈ 1.6M per 4-guard check.

## Run everything
```bash
(cd circuits && node --test test/circuits.test.ts)
(cd contracts && forge test)                      # needs network for the fork tests
(cd sdk && pnpm install --ignore-workspace && pnpm test)   # spawns anvil fork
(cd mcp && pnpm install --ignore-workspace && pnpm test)
pnpm install && pnpm build                        # static site in out/
```

## Deploy to X Layer (spends real OKB — not yet run)
```bash
RPC_URL=https://rpc.xlayer.tech PRIVATE_KEY=0x… TAPEOUT=1 NAME=xlayer node sdk/scripts/deploy.ts
```
Tapes out the 3 circuits, deploys `Tripwire` (fee token USDT0), registers the 5 default guards, writes `deployments/xlayer.json`.
Needs ~0.1 OKB.

## Use from an agent (MCP)
```json
{ "mcpServers": { "tripwire": { "command": "node", "args": ["mcp/src/server.ts"],
  "env": { "TRIPWIRE_ADDRESS": "0x…", "AGENT_PRIVATE_KEY": "0x…", "RPC_URL": "https://rpc.xlayer.tech" } } } }
```
`check_action` is a free dry-run by default; `execute: true` records the decision onchain. Pair it with `GuardedWallet`
so the guard is enforced by the contract, not just advised.

## Known limits (honest)
- Circuits compare numbers the contract computes; state (spend, strikes, allowlist) lives in the contract. The circuit's value is an
  immutable, ownable, fee-earning decision rule.
- Slippage guard takes quoted/min-out from the caller; no swap router is bundled yet.
- Not audited. Not deployed to mainnet yet. DeWEB publishing of the UI is not done (see `docs/plan.md`).
- Similar projects exist (Fusebox, ExitProof); Tripwire's angle is generic composable guards + SDK/MCP + enforcing wallet.

## Testnet
X Layer testnet (1952) has no TapeOut, so testnet demos use `TapeLite`, a stand-in processor that runs the same netlists (parity-tested against the real one). See `docs/testnet-plan.md`.
```bash
export RPC_URL=https://testrpc.xlayer.tech CHAIN_ID=1952 PRIVATE_KEY=0x…
DEPLOY_TAPELITE=1 MOCK_TOKEN=1 TAPEOUT=1 NAME=testnet node sdk/scripts/deploy.ts
NAME=testnet node sdk/scripts/seed-demo.ts
```
