<p align="center">
  <img src="public/tripwire-logo.png" alt="Tripwire logo" width="128" height="128" />
</p>

<h1 align="center">Tripwire</h1>

<p align="center">
  <b>Onchain guardrails that keep AI agents from overspending on X Layer.</b>
</p>

<p align="center">
  <img alt="X Layer testnet" src="https://img.shields.io/badge/X%20Layer-testnet%20live-c4fa4f?labelColor=141615" />
  <img alt="TapeOut circuits" src="https://img.shields.io/badge/TapeOut-NAND%20circuits-294634?labelColor=141615" />
  <img alt="Tests" src="https://img.shields.io/badge/tests-73-26633b?labelColor=141615" />
  <img alt="MCP" src="https://img.shields.io/badge/agents-MCP%20%2B%20SDK-805616?labelColor=141615" />
</p>

<p align="center">
  <a href="#live-on-x-layer-testnet">Live deployment</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#using-tripwire-from-an-agent-mcp">MCP for agents</a> ·
  <code>/app</code> dashboard · <code>/pitch</code> deck
</p>

---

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

Deployed on X Layer testnet (chain 1952) at block 48001598. Open `/app` and the dashboard loads this deployment by default.

| Contract | Address |
|---|---|
| Tripwire | [`0x98875697479d9d25913d17d309606d433b3905fd`](https://www.oklink.com/xlayer-test/address/0x98875697479d9d25913d17d309606d433b3905fd) |
| GuardedWallet (demo, policy #0) | [`0x8b5ac02a95f6f1fd6fd7d2401246030f58eee942`](https://www.oklink.com/xlayer-test/address/0x8b5ac02a95f6f1fd6fd7d2401246030f58eee942) |
| TapeLite processor (stand-in for TapeOut) | [`0x426fef183ca7f864a02de55b97ab5e4890bfcd22`](https://www.oklink.com/xlayer-test/address/0x426fef183ca7f864a02de55b97ab5e4890bfcd22) |
| Fee token (mock USDT0) | [`0x5d472b96b8177470e228dcf16d9b6492ff6dea94`](https://www.oklink.com/xlayer-test/address/0x5d472b96b8177470e228dcf16d9b6492ff6dea94) |
| Deployer (policy owner, guard author) | [`0x5CEb8f73d28894FE2CFf424Ef2a0f01c1C3F8Eb4`](https://www.oklink.com/xlayer-test/address/0x5CEb8f73d28894FE2CFf424Ef2a0f01c1C3F8Eb4) |
| Demo agent | [`0xa5E7fD226B8ea166E96d60231bCC5901aA27bD3D`](https://www.oklink.com/xlayer-test/address/0xa5E7fD226B8ea166E96d60231bCC5901aA27bD3D) |

| Circuit | ID | Used by |
|---|---|---|
| `LTE32` | #1 | PerPaymentCap (guard #1), DailyCap (#2), SlippageBand (#4) |
| `LT32` | #2 | Breaker (guard #3) |
| `BIT` | #3 | PayeeAllowlist (guard #0) |

### Demo run

Policy #0 allows approved payees only, 20 per payment and 50 per day, with a breaker at 3 strikes. The agent made six payments
through its GuardedWallet, which started with 100:

| # | Payment | Result | Transaction |
|---|---|---|---|
| 1 | Pay 10 to approved payee | ✅ Allowed | [`0x4b295345…669c51`](https://www.oklink.com/xlayer-test/tx/0x4b2953459c5be5b4da1005ab77232b2b1cbb02bccc04aefb6531677396669c51) |
| 2 | Pay 25 to approved payee (over per-payment cap 20) | ⛔ Blocked | [`0xac4a7e30…da7ad5`](https://www.oklink.com/xlayer-test/tx/0xac4a7e30ec6347e866cb67f711ca80c3fc943f11d85f09ad787f17b11cda7ad5) |
| 3 | Pay 5 to unknown address | ⛔ Blocked | [`0x6c2ec6d6…35589d`](https://www.oklink.com/xlayer-test/tx/0x6c2ec6d60aeb6c54129204df2d125f68506a0bd2ef8ae0c32065ef373535589d) |
| 4 | Pay 20 to approved payee | ✅ Allowed | [`0x27622b02…14c89e`](https://www.oklink.com/xlayer-test/tx/0x27622b021b1e0fc5db68ba4f117ae7b56c6e2bbfa68e9c201d79bb0f8614c89e) |
| 5 | Pay 20 to approved payee (30+20 = 50, at the daily cap) | ✅ Allowed | [`0xd0500881…2f511f`](https://www.oklink.com/xlayer-test/tx/0xd0500881ac7f52aeff36b052c722dc520be66046ad407487ae00b920622f511f) |
| 6 | Pay 1 to approved payee (over the 50 daily cap) | ⛔ Blocked | [`0x1253f89a…b83e84`](https://www.oklink.com/xlayer-test/tx/0x1253f89ab78baf6624102afec8bd9f75c8d3905c3d78f97df83f9e658fb83e84) |

The wallet ended with 50, and the approved payee received 50. Every result above is a `Checked` event on the Tripwire contract.

> TapeOut has no testnet deployment, so testnet uses **TapeLite**, a stand-in processor that runs the same netlists and is
> parity-tested against the real TapeOut processor on a mainnet fork. A mainnet deployment uses the TapeOut processor directly; that has not been deployed yet.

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
