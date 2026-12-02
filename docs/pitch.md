# Pitch: **Tripwire** — onchain guardrails for AI agents & swaps (X Layer + TapeOut)

> Working name. Status: DRAFT. Items marked **[TBD]** are unverified and must be confirmed from TapeOut docs before submitting.

## One-liner
Tripwire lets anyone put verifiable safety rules in front of money. An agent or dapp asks "may I do this?", a TapeOut circuit on X Layer answers yes/no inside the same transaction, and the rule author earns a fee for every check.

## Problem
- AI agents are getting wallets (OKX Agentic Wallet, x402 payments), but the only protection is the agent's own prompt or an offchain server that can be bypassed or go down.
- Swappers lose money to honeypots, rug tokens and fat-finger slippage. Checks today are offchain scanners you have to trust.
- Teams that want guardrails build them from scratch each time (Fusebox for wallets, ExitProof for swaps — both single-purpose).

## Solution
1. **Guard library** — small TapeOut circuits (NAND/LATCH): daily cap, per-payment cap, payee allowlist, two-of-three approval, circuit-breaker latch (stops after N bad events), sell-ability check, slippage band.
2. **Policy composer (web, no-code)** — pick guards, set parameters, get a policy ID. Guards stack: any "no" blocks.
3. **Integrations people actually use** — a Solidity `Tripwire.check()` modifier, a TypeScript SDK, and an **MCP server** so any AI agent can call `check_action` before paying or swapping.
4. **Guarded swap router on X Layer** — one-click demo of the whole thing.
5. **Decision log** — every allow/deny emitted as an event; blocked actions can be pushed to the owner via TapeSend inbox **[TBD: confirm TapeSend usage]**.

## Why TapeOut (and why not a normal contract)
- The rule is a **circuit NFT**: its logic is immutable and publicly verifiable, so users trust the rule without trusting the operator.
- Rules are **ownable and tradable**: authors mint a circuit once, and earn per check. That is the incentive that fills the library.
- Frontend is hosted on **DeWEB**, so the policy composer cannot be taken down or silently changed.

## Target users & how to reach them
| User | Need | Reach |
|---|---|---|
| Agent builders (OKX Agentic Wallet / MCP / x402 devs) | Safe spending limits for autonomous agents | OKX.AI & Build X community, MCP directories, X dev posts |
| Wallet/dapp teams on X Layer | Drop-in swap and payment protection | SDK + docs, direct outreach to X Layer projects |
| Circuit authors | Monetise a rule they design | TapeOut affiliate/builder community, Telegram |
| Retail traders | Don't buy what you can't sell | Guarded router front-end (DeWEB) |

## Revenue model (why people pay and keep using)
- **Per-check fee** (paid by integrator, prepaid balance): split e.g. 90% circuit author / 10% Tripwire (same pattern Fusebox uses; confirm fee-token **[TBD]**).
- **Router fee** on guarded swaps (a few bps).
- **Pro tier**: hosted alerts, policy templates, audit export for teams.
- Retention: a policy lives with the wallet/agent; once limits are set, every transaction runs through it (high switching cost, recurring usage). Authors keep earning, so they keep shipping guards.

## Differentiation (be honest)
- **Fusebox** = guards locked inside its own wallet. **ExitProof** = one swap check. **Tripwire** = a shared, composable guard marketplace callable from *any* contract or agent via SDK/MCP, with a no-code composer.
- Risk: similar to Fusebox's registry. Win on breadth (guards + router + MCP), UX, and agent integration with OKX tooling.

## Product readiness target (by Dec 7)
- [ ] 4–5 guard circuits taped out on X Layer (cap, payee allowlist, breaker latch, slippage band, sell-check)
- [ ] `TripwireRegistry` + `check()` contract, fee accounting, tests
- [ ] Guarded swap router (one DEX route)
- [ ] Policy composer on DeWEB
- [ ] SDK + MCP server (`check_action`)
- [ ] 3-min demo video, README, submission form

## Demo script (≤3 min)
1. **0:00 Problem** – agent with $ wallet; scam token swap goes through → loss. (20s)
2. **0:20 Compose** – open DeWEB composer, stack: daily cap $50 + payee allowlist + breaker. Get policy ID. (30s)
3. **0:50 Block** – agent via MCP tries to pay unknown payee → denied; tries scam-token swap → denied; Decision events + TapeSend alert. (50s)
4. **1:40 Allow** – legit payment passes, fee splits to circuit author shown onchain. (30s)
5. **2:10 Business** – authors earn per check, integrators prepay, router bps, pro tier. (30s)
6. **2:40 TapeOut usage** – circuits (processor + IDs), DeWEB frontend, TapeKit verification. (20s)

## Submission checklist
- Processor contract address + circuit IDs **[TBD]**
- Access link (DeWEB `.tape` name + mirror) and list of TapeOut features used
- Description covering product, users, revenue, retention (above)
- Demo video ≤3 min; Google Form https://forms.gle/EoDNbxQ65dev1wFd9 before **Dec 7 23:59 UTC**

## Biggest risks / unknowns
1. Exact circuit netlist format and `eval`/`step` ABI **[TBD – read TapeKit GUIDE.md / tapeout.net]**
2. Cost/token for taping out circuits and DeWEB activation on X Layer **[TBD]**
3. Whether I can use an existing processor (FAQ says yes) vs. needing mine
4. Sell-check circuit: circuits are tiny boolean logic, so the *simulation* of a sell must be done by the router/contract and fed in as inputs; the circuit only decides on them. Keep this honest in the pitch.
5. Overlap with Fusebox/ExitProof — mitigated by the marketplace + MCP angle.

## Fallback
If the circuit toolchain is too undocumented, ship Tripwire with fewer guards (cap, allowlist, breaker) and drop the sell-check; the story still holds.
