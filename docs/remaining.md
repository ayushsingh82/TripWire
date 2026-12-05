# What's left (as of 2026-12-02) — deadline Dec 7 2026 23:59 UTC

Track chosen: **testnet** (X Layer testnet, chain 1952). Mainnet is optional and only matters for the official submission (see risk below).

## Do next — needs you
| # | Task | Notes | Effort |
|---|---|---|---|
| 1 | **Get testnet OKB** | From the X Layer faucet (URL/limits unverified — check OKX's X Layer docs). Need ~0.1 OKB; deploy + seed is cheap (TapeLite has no tape-out fee). | 10 min |
| 2 | **Real testnet deploy** | Commands below. Everything has been rehearsed on a local fork of testnet. | 15 min |
| 3 | **Record the demo video (≤3 min)** | Script: `demo-script.md`. Show the TESTNET banner and say TapeLite honestly. | 1–2 h |
| 4 | **Submit the Google Form** | https://forms.gle/EoDNbxQ65dev1wFd9 | 30 min |

### Testnet deploy + seed
```bash
cd contracts && forge build && cd ..           # artifacts needed by the scripts
export RPC_URL=https://testrpc.xlayer.tech CHAIN_ID=1952 PRIVATE_KEY=0x<funded testnet key>
DEPLOY_TAPELITE=1 MOCK_TOKEN=1 TAPEOUT=1 NAME=testnet node sdk/scripts/deploy.ts
NAME=testnet node sdk/scripts/seed-demo.ts      # GuardedWallet + policy + scripted ALLOW/BLOCK run
```
Outputs `deployments/testnet.json` and `deployments/testnet.demo.json` (the latter holds a throwaway testnet agent key; it is gitignored).
Then: put the Tripwire address into the app (`/app`, Testnet), and paste the addresses into the submission.

## Biggest risk — read this
**TapeOut has no testnet deployment** (verified: no code at the processor/factory/transistors addresses on chain 1952). Testnet therefore uses `TapeLite`, a stand-in that runs the same netlists (parity-tested against the real processor on a mainnet fork). The hackathon requires TapeOut circuits/contracts on X Layer **with a processor address + circuit IDs**; a stand-in likely won't qualify. Options, cheapest first:
1. Ask TapeOut's support Telegram (https://t.me/+-7ouB60aYig2MmM1) whether a testnet deployment exists → if yes, set `PROCESSOR=0x…`, drop `DEPLOY_TAPELITE`.
2. Do the mainnet deploy for the official submission (~0.1 OKB): `RPC_URL=https://rpc.xlayer.tech CHAIN_ID=196 PRIVATE_KEY=0x… TAPEOUT=1 NAME=xlayer node sdk/scripts/deploy.ts`, keep testnet for demos.
3. Submit testnet only and state clearly it uses a TapeOut-compatible stand-in.

## Not done — can build without you
| # | Task | Notes |
|---|---|---|
| 5 | **Publish the site to DeWEB** | Needs a circuit container + domain activation on mainnet (no TapeOut on testnet). Next's export uses absolute `/_next/…` paths; TapeKit asks for relative ones. Fallback: Vercel + note. |
| 6 | **Swap router with live quotes** | Cut. Slippage guard exists but nothing feeds it real quotes. |
| 7 | ~~Invariant tests~~ | ✅ Done (4 invariants; found and fixed a rounding bug). |
| 8 | **Browser test of `/app` wallet actions** | Planned for right after the real testnet deploy (needs a wallet on chain 1952 + the live addresses): connect, create policy, allow payee, deposit, read decision log. |
| 9 | ~~`/app` polish~~ | ✅ Done (token decimals, tx links, wrong-network warning). Still verify in a real wallet. |
| 10 | ~~SDK e2e on TapeLite~~ | ✅ Done (6 tests, local anvil). MCP on TapeLite not separately run. |

## Known limits to state honestly
- Not audited. Testnet uses TapeLite (not TapeOut); gas differs (617k vs 481k per 190-NAND eval).
- Circuits compare numbers the contract computes; state (spend, strikes, allowlist) lives in the contract.
- Overlaps with Fusebox / ExitProof; our angle is generic composable guards + SDK/MCP + enforcing wallet.
- Guard author is paid the stored `author`, not whoever owns the circuit NFT later.
- ~1.6M gas per 4-guard check on the real processor (~1.9M on TapeLite).

## Submission checklist
- [ ] Description: product, users + reach, revenue model, why users pay and stay (`pitch.md`)
- [ ] Processor address + circuit IDs (real TapeOut = mainnet; see risk)
- [ ] Access link (hosted URL / DeWEB) + which TapeOut features are used
- [ ] What was built during the event (all of it)
- [ ] Demo video ≤ 3 min
- [ ] Submit before **Dec 7 23:59 UTC**, aim for noon

## Schedule
| Day | Do |
|---|---|
| Dec 3 | Faucet + real testnet deploy/seed; message TapeOut about testnet; items 7, 10 |
| Dec 4 | Browser-test `/app` (8, 9); decide mainnet vs testnet submission |
| Dec 5 | DeWEB attempt if going mainnet; dry-run the demo |
| Dec 6 | Record video; fill form |
| Dec 7 | Submit by noon; buffer |
