# Tripwire — Architecture

> Assumption flag: the TapeOut processor ABI is **unverified**. Everything below treats it as
> `eval(uint256 circuitId, uint256 inputs) view returns (uint256 outputs)` (bit-packed; output bit0 = allow).
> Confirm against TapeOut docs; only `ITapeProcessor` + the MockProcessor should need to change.

## Components
```
 Agent / dapp / wallet ──(MCP | SDK | Solidity)──▶  Tripwire.check(policyId, action)
                                                       │
                          ┌────────────────────────────┼───────────────────────────┐
                          ▼                            ▼                           ▼
                   build circuit inputs       ITapeProcessor.eval            fee accounting
                   (from policy state)        (circuit NFT logic, X Layer)   author 90% / protocol 10%
                          │                            │
                          └──────── Decision event (policy, guard, in, out, allowed) ───▶ indexer / UI / TapeSend
```

| Layer | Path | Role |
|---|---|---|
| Contracts | `contracts/src` | Guard registry, policies, check, fees, router |
| Circuits | `circuits/` | NAND netlists + simulator; tape-out scripts |
| SDK | `sdk/` | viem client: create policy, check, decode decisions |
| MCP | `mcp/` | `check_action` etc. for AI agents |
| Web | `app/` | Minimal policy composer + decision log (Next.js, static export for DeWEB) |
| Docs | `docs/` | plan, pitch, research |

## Contracts

### `Tripwire`
- **Guard**: `{author, circuitId, kind, fee, active}`. Anyone registers a guard (author must be circuit NFT holder — TBD if verifiable on-chain; else self-declared).
- **Policy**: `{owner, consumer, feeToken-balance, unit, guards[], params[]}`. `consumer` = the wallet/agent/router allowed to call `check`.
- **Action**: `{token, payee, amount, quotedOut, minOut}` (last two only for slippage guard).
- **check()**: for each guard in order → build inputs → `processor.eval` (try/catch; any revert ⇒ deny, **fail closed**) → charge fee → emit `Decision`. First deny short-circuits, increments breaker strikes. If all allow → commit state (daily spend).
- **Fees**: policy owner prepays `deposit(policyId, amount)`; per evaluation `fee` is debited; `protocolBps` (default 1000 = 10%, cap 2000) to protocol, rest to author's `earnings`. `withdraw()` for authors/protocol.
- **Day rollover**: `day = block.timestamp / 1 days`; spend resets when day changes.

### Guard kinds → circuit contracts
Circuits are boolean logic, so numbers are scaled to 32 bits (`value / unit`, saturating) and compared by a NAND comparator:

| Kind | Circuit | Input layout (uint32 fields, low→high) | Allow when |
|---|---|---|---|
| DailyCap | `LTE32` | `a = spentToday+amount`, `b = cap` | a ≤ b |
| PerPaymentCap | `LTE32` | `a = amount`, `b = cap` | a ≤ b |
| Breaker | `LT32` | `a = strikes`, `b = threshold` | a < b |
| SlippageBand | `LTE32` | `a = slippageBps`, `b = maxBps` | a ≤ b |
| PayeeAllowlist | `BIT` | bit0 = payee on allowlist | bit = 1 |

So only three circuits to tape out: `LTE32`, `LT32`, `BIT`. They're reusable by *anyone* (marketplace seeds); authors can mint variants (e.g. different fee).
Honest limit: circuits compare numbers the contract computed; the contract (not the circuit) holds state and does simulation (e.g. sell-check feeds a result bit). Value of the circuit = immutable, public, ownable decision rule + fee stream.

### `GuardedRouter` (P3)
Wraps a DEX swap: computes `quotedOut/minOut`, calls `Tripwire.check`, swaps only if allowed. One route on X Layer for the demo.

## Security notes
- Fail-closed on processor revert/garbage output.
- `check` is callable only by policy `consumer` (or owner) — otherwise anyone could burn strikes/spend.
- Reentrancy: state updated before external calls; processor is `view`.
- Saturating casts to avoid overflow bypass (large amount must not wrap to a small value).
- No upgradeability in v1.

## Deployment record
`deployments/xlayer.json` (chainId 196): processor, circuit IDs, Tripwire, router, token. TBD.
