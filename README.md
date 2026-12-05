# Tripwire

**Onchain guardrails that keep AI agents from overspending on X Layer.**

You set the limits, such as daily spending caps, per-payment caps, approved payees and slippage limits. TapeOut circuits check every
payment an agent makes against those limits, so the rules are public and can't be changed. Circuit authors earn a fee on each check.

Built for the X Layer × TapeOut "TapeOut Accelerate" hackathon.

---

## Why Tripwire

AI agents now hold wallets and move real money. A spending limit written into a prompt can be ignored, jailbroken or simply
misread. Tripwire moves the limit out of the prompt and onto the chain: before an agent pays, a public circuit decides whether the
payment is allowed, and the wallet contract refuses to send it if the answer is no.

## Features

- **Enforced, not advised.** `GuardedWallet` blocks any action the policy denies at the contract level.
- **Composable guards.** Combine daily caps, per-payment caps, payee allowlists, a circuit breaker and slippage bands into one policy.
- **Public, immutable rules.** Each guard is a TapeOut NAND circuit minted as an NFT, so anyone can verify what it does.
- **Paid authorship.** Circuit authors earn 90% of the fee on every check that uses their circuit.
- **Built for agents.** A viem SDK and an MCP server let any agent check an action before it acts.
- **Full audit trail.** Every allow and block is emitted as an onchain event and shown in the dashboard.

## Live on X Layer testnet

| Contract | Address |
|---|---|
| Tripwire | [`0x98875697479d9d25913d17d309606d433b3905fd`](https://www.oklink.com/xlayer-test/address/0x98875697479d9d25913d17d309606d433b3905fd) |
| GuardedWallet (demo, policy #0) | [`0x8b5ac02a95f6f1fd6fd7d2401246030f58eee942`](https://www.oklink.com/xlayer-test/address/0x8b5ac02a95f6f1fd6fd7d2401246030f58eee942) |
| TapeLite processor (stand-in) | [`0x426fef183ca7f864a02de55b97ab5e4890bfcd22`](https://www.oklink.com/xlayer-test/address/0x426fef183ca7f864a02de55b97ab5e4890bfcd22) |
| Fee token (mock USDT0) | [`0x5d472b96b8177470e228dcf16d9b6492ff6dea94`](https://www.oklink.com/xlayer-test/address/0x5d472b96b8177470e228dcf16d9b6492ff6dea94) |

Circuits: `LTE32` #1, `LT32` #2, `BIT` #3. Guards: PayeeAllowlist #0, PerPaymentCap #1, DailyCap #2, Breaker #3, SlippageBand #4.

The demo policy allows approved payees only, 20 per payment and 50 per day, with a breaker at 3 strikes. The seeded run made six
payments through the GuardedWallet: three were allowed and three were blocked (over the per-payment cap, an unknown payee, and over
the daily cap). Open `/app` to see them; the dashboard loads this deployment by default.

## How it works

```
agent ──MCP/SDK──▶ Tripwire.check(policy, action) ──▶ TapeOut processor.eval(circuit) ──▶ allow / deny + Decision event
                         │                                                                      │
              GuardedWallet (enforces)                                             fee: 90% author / 10% protocol
```

1. An agent asks Tripwire, through the SDK or the MCP server, whether an action such as a payment or a swap is allowed.
2. Tripwire evaluates each guard in the agent's policy on the TapeOut processor. Each guard is a NAND-logic circuit minted as an NFT.
3. The result (allow or deny) is emitted as a `Decision` event. `GuardedWallet` enforces the result at the contract level, so a denied
   action cannot go through.
4. Each check pays a fee: 90% to the circuit author and 10% to the protocol.

## Guards

| Guard | Circuit | Purpose |
|---|---|---|
| DailyCap | `LTE32` | Limits total spend per day |
| PerPaymentCap | `LTE32` | Limits the size of a single payment |
| SlippageBand | `LTE32` | Rejects swaps beyond a slippage tolerance |
| Breaker | `LT32` | Halts the agent after repeated violations |
| PayeeAllowlist | `BIT` | Restricts payments to approved addresses |

The contract scales values to 32 bits, and the circuits compare them with NAND logic. Three circuits cover all five guards.

- **TapeOut processor (X Layer mainnet, chain 196):** OrderGuard `0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355`
- **Tape-out cost:** about 0.045 OKB for all three circuits
- **Gas:** about 1.6M per check with four guards

## Repository structure

| Path | Contents | Tests |
|---|---|---|
| `contracts/` | `Tripwire`, `GuardedWallet` and `TapeLite` (a testnet stand-in for the processor) | 51 Foundry tests: 4 invariant tests, 4 mainnet-fork tests against the real processor, and 5 parity tests comparing the real processor with TapeLite |
| `circuits/` | TAP-02 NAND builder and simulator (`LTE32`, `LT32`, `BIT`), plus the fork tape-out script | 5 |
| `sdk/` | viem SDK, plus `scripts/deploy.ts` and `scripts/seed-demo.ts` | 11 end-to-end: 5 on a mainnet fork with the real processor, 6 on a local TapeLite chain |
| `mcp/` | MCP server with `list_guards`, `get_policy`, `check_action` and `explain_decision` | 6 end-to-end over stdio |
| `app/` | Next.js static site: landing page at `/`, and a dashboard at `/app` with an overview, guards, a policy composer, a decision log and settings | Build passes |
| `docs/` | Plan, architecture, pitch and TapeOut ABI research | — |

## Getting started

### Run the web app

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm build      # static export to out/
```

### Run the tests

```bash
(cd circuits && node --test test/circuits.test.ts)
(cd contracts && forge test)                                # fork tests need network access
(cd sdk && pnpm install --ignore-workspace && pnpm test)    # starts an anvil fork
(cd mcp && pnpm install --ignore-workspace && pnpm test)
```

## Deployment

### X Layer mainnet

Mainnet deployment spends real OKB, and it has not been run yet. It needs about 0.1 OKB.

```bash
RPC_URL=https://rpc.xlayer.tech PRIVATE_KEY=0x… TAPEOUT=1 NAME=xlayer node sdk/scripts/deploy.ts
```

The script tapes out the three circuits, deploys `Tripwire` with USDT0 as the fee token, registers the five default guards and writes
`deployments/xlayer.json`.

### X Layer testnet

TapeOut is not available on X Layer testnet (chain 1952), so testnet demos use `TapeLite`. It runs the same netlists and is
parity-tested against the real processor. See `docs/testnet-plan.md`.

```bash
export RPC_URL=https://testrpc.xlayer.tech CHAIN_ID=1952 PRIVATE_KEY=0x…
DEPLOY_TAPELITE=1 MOCK_TOKEN=1 TAPEOUT=1 NAME=testnet node sdk/scripts/deploy.ts
NAME=testnet node sdk/scripts/seed-demo.ts
```

## Using Tripwire from an agent (MCP)

```json
{
  "mcpServers": {
    "tripwire": {
      "command": "node",
      "args": ["mcp/src/server.ts"],
      "env": {
        "TRIPWIRE_ADDRESS": "0x…",
        "AGENT_PRIVATE_KEY": "0x…",
        "RPC_URL": "https://rpc.xlayer.tech"
      }
    }
  }
}
```

By default, `check_action` is a free dry run. Pass `execute: true` to record the decision onchain. Pair it with `GuardedWallet` so the
contract enforces the guard instead of only advising the agent.

## Limitations

- The circuits compare numbers that the contract computes. State such as spend totals, strike counts and the allowlist lives in the
  contract. The circuit provides an immutable, ownable decision rule that earns fees.
- The slippage guard takes the quoted and minimum output amounts from the caller. No swap router is bundled yet.
- The contracts have not been audited and are not deployed to mainnet yet.
- The UI has not been published to DeWEB yet. See `docs/plan.md`.
- Similar projects exist, such as Fusebox and ExitProof. Tripwire focuses on composable general-purpose guards, an SDK and MCP server,
  and a wallet that enforces decisions.

## Roadmap

- [ ] Deploy to X Layer mainnet with the real TapeOut processor
- [ ] Bundle a swap router with live quotes for the slippage guard
- [ ] Publish the UI to DeWEB
- [ ] Open guard registration so anyone can author and monetize new circuits
- [ ] Security audit of the contracts

## Acknowledgements

- [X Layer](https://web3.okx.com/xlayer) for the network and the Build X hackathon
- [TapeOut](https://x.com/TapeOutWorld) for the circuit processor, and [TapeKit](https://github.com/TapeOutProtocol/TapeKit) for the tooling

## Contributing

Issues and pull requests are welcome. If you have an idea for a new guard, open an issue that describes the rule it should enforce and
the values it needs to compare.

---

<p align="center">
  <b>Tripwire</b>: agents get wallets, and Tripwire gives them limits.<br/>
  Built on X Layer with TapeOut circuits.
</p>
