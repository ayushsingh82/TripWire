# Demo script (≤3 min)

Setup before recording: deployed contracts on X Layer, one GuardedWallet funded with 100 USDT0, policy = allowlist + 20/payment + 50/day + breaker 3.

1. **0:00 Problem (20s)** — "Agents get wallets; the only guardrail is a prompt. One bad tool call drains it."
2. **0:20 Compose (30s)** — UI: pick guards (allowlist, per-payment 20, daily 50, breaker 3) → Create policy. Show guards are TapeOut circuits (#IDs).
3. **0:50 Agent blocked (50s)** — Claude/agent via MCP: `check_action` pay 25 → BLOCKED (PerPaymentCap); pay to unknown address → BLOCKED (allowlist). `explain_decision` shows which circuit said no. GuardedWallet balance unchanged.
4. **1:40 Agent allowed (30s)** — pay 10 to allowlisted payee → ALLOWED → GuardedWallet transfers. Decision log shows ALLOW. Show fee split: author earnings increase.
5. **2:10 Business (30s)** — authors mint a circuit once, earn per check; integrators prepay; pro tier alerts; router bps later.
6. **2:40 TapeOut usage (20s)** — processor address, circuit IDs, DeWEB-hosted UI (if published), all verifiable onchain.
