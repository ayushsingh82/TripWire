# Commit plan — 24 commits (22 done)

Repo: `okx/tripwire`, branch `main`, remote `origin` = https://github.com/ayushsingh82/TripWire.git
Base commit: `19f9596` "Initial commit from Create Next App".
Commits use the repo's git identity (`ayushsingh82`) with **no Claude co-author line**, 4–5 minutes apart, pushed right after each commit.
Last updated: 5 Dec 2026. Progress: **22 of 24 committed and pushed.**

| # | Status | Hash | Time | Commit message | What it contains |
|---|--------|------|------|----------------|------------------|
| 1 | Done, pushed | 97c7a6c | 17:31:22 | chore: ignore build output and per-package node_modules, drop Next template assets | .gitignore, deleted template files |
| 2 | Done, pushed | ca3258e | 17:36:24 | docs: hackathon research (rules, prizes, judging, FAQ, links) | overview, links and FAQ, TapeOut X profile |
| 3 | Done, pushed | 7b16059 | 17:41:27 | docs: TapeOut tooling and processor ABI research | tooling notes, ABI notes |
| 4 | Done, pushed | 62fa857 | 18:39:47 | docs: idea shortlist, pitch and architecture | ideas, pitch, architecture |
| 5 | Done, pushed | 287059f | 18:44:49 | feat(contracts): foundry project with TapeOut processor interface | foundry config, forge-std, ITapeProcessor, IERC20Min |
| 6 | Done, pushed | 4578f01 | 18:49:52 | feat(contracts): Tripwire registry, policies, check() and fee split | Tripwire.sol (original floor rounding) |
| 7 | Done, pushed | b7ee12d | 23:44:33 | test(contracts): Tripwire unit and fuzz tests with mock processor | Tripwire.t.sol, mocks |
| 8 | Done, pushed | ca1cda2 | 23:49:39 | feat(circuits): TAP-02 NAND netlist builder and simulator | tap02.ts |
| 9 | Done, pushed | 817b912 | 23:54:48 | feat(circuits): LTE32, LT32 and BIT comparators with tests | circuits, tests, emit script, netlist hex files |
| 10 | Done, pushed | e494582 | 16:06:59 (4 Dec) | test(contracts): run Tripwire against the real X Layer processor on a fork | TripwireFork.t.sol, fork tape-out script |
| 11 | Done, pushed | 75405a9 | 16:11:02 (4 Dec) | feat(contracts): GuardedWallet that only pays when the policy allows | GuardedWallet.sol and tests |
| 12 | Done, pushed | 948f332 | 16:15:05 (4 Dec) | feat(contracts): TapeLite stand-in processor for testnet | TapeLite.sol and tests |
| 13 | Done, pushed | 6693c89 | 16:20:48 (4 Dec) | test(contracts): parity of TapeLite with the real processor, Tripwire on TapeLite | parity test, Tripwire-on-TapeLite test |
| 14 | Done, pushed | 7c3b7da | 18:20:55 (4 Dec) | fix(contracts): round scaled amounts up so a sub-unit overage can't pass a cap | _scale fix and regression test |
| 15 | Done, pushed | 0807508 | 18:25:58 (4 Dec) | test(contracts): invariants for fee conservation and caps | TripwireInvariant.t.sol |
| 16 | Done, pushed | 7b1c501 | 18:31:00 (4 Dec) | feat(sdk): viem client for Tripwire with dry-run check and decision log | SDK source, ABI, chains |
| 17 | Done, pushed | de5e6ba | 18:36:27 (4 Dec) | test(sdk): end-to-end on a fork with the real processor | e2e.test.ts |
| 18 | Done, pushed | 4d680a7 | 22:27:30 (4 Dec) | feat(sdk): deploy and demo-seed scripts with a local TapeLite end-to-end test | deploy and seed scripts, e2e-tapelite.test.ts |
| 19 | Done, pushed | 54c7518 | 22:31:33 (4 Dec) | feat(mcp): MCP server with check_action, explain_decision and policy tools | server and tests |
| 20 | Done, pushed | fe6b4a1 | 23:11:22 (4 Dec) | feat(app): Evac-style theme, layout, logo and candy icons | styles, layout, logo, icons, nav and footer |
| 21 | Done, pushed | 4637718 | 06:45:35 (5 Dec) | feat(app): landing page with animated hero | Hero.tsx, page.tsx |
| 22 | Done, pushed | 71910b3 | 06:49:38 (5 Dec) | feat(app): policy composer and decision log at /app, static export config | /app page, Next config, package files |
| 23 | Pending | — | — | docs: build plan, testnet plan, remaining work and demo script | plan, testnet plan, remaining, demo script, commit plan |
| 24 | Pending | — | — | docs: README with structure, run and deploy instructions | README.md |

## Notes
- **Commit 6 vs 14:** the working tree already has the final `Tripwire.sol` (ceil-rounding `_scale`). Commit 6 was staged from a copy with the original floor rounding (`value / unit`), so the working tree still differs from HEAD by that one line. Commit 14 applies the fix, and the regression test must stay out of commit 7.
- **Commit 7:** `test_capRoundsUpSoSubUnitOverageIsBlocked` was held out of the committed `Tripwire.t.sol` (17 tests pass on floor rounding); it is still in the working tree for #14. `circuits/script/fork-tapeout.sh` was held out of #9 for #10.
- **Commit 5:** `contracts/README.md` was not included; it is still untracked. `forge-std` is vendored as plain files (1.3 MB), not a submodule.
- **Never committed:** `node_modules/`, `contracts/out/`, `contracts/cache/`, `out/` (static build), `deployments/*.demo.json` (throwaway agent key), any private keys.
- **Still untracked or modified, for later commits:** `README.md`, `app/*`, `circuits/`, `lib/`, `mcp/`, `sdk/`, `contracts/test/`, `contracts/script/`, the remaining `contracts/src/*.sol`, remaining `docs/*.md`, `package.json`, `pnpm-lock.yaml`, `next.config.ts`, `tsconfig.json`.
- Run the full check after #24: `forge test`, `circuits`, `sdk`, `mcp`, `pnpm build`.
