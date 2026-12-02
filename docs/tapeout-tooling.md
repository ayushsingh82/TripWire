# TapeOut – what it is & tooling

Sources: TapeKit README, Fusebox README, web searches (third-party; unverified on-chain). Official docs not found. NAND/LATCH, TapeCode, FabX, PoD were not documented in anything I could read.

## Core model
- **Circuit** = NFT (ERC-6551 account) on a numbered **processor**. "Tape-out" = minting a circuit on-chain (not silicon).
- Processors evaluate small logic circuits (**NAND / LATCH** netlists) on-chain: `eval` (stateless) / `step` (stateful latch). Any contract can call them.
- Each circuit owns a **container** holding a whole static website (files + on-chain SHA-256) → this is **DeWEB**. Holder of the NFT controls the site; transferring the NFT moves it.
- Names: `<#ID>.<chain-area>.<processor>.tape`, e.g. `1.2.0` on X Layer.
- Processors frozen on BNB/X Layer/Base on 2026-10-22 (immutable); factory still upgradeable.
- X Layer = chainId 196. Native modules deployed Sep 19 2026: Processor Factory, Circuit Container, Website Repository, TapeSend.

## Tools
| Tool | What it does |
|---|---|
| **DeWEB** | Static sites stored fully on-chain, served via `tape://` / `*.tapekit.org` |
| **TapeKit** | Open-source browser kernel (MIT): reads site bytes from chain, verifies SHA-256, needs ≥2 node quorum. Pieces: kernel, service-worker gateway, Chrome extension, viewer, TapeSend client |
| **TapeSend** | On-chain inbox/messaging between containers; `DeWebHub` (same address on every chain, e.g. `0xe61A…25ee`) |
| **TapeCode** | App-development tooling (details unknown) |
| **FabX** | Listed in ecosystem; purpose unknown |
| **PoD** | Mechanism mentioned in hackathon text; unknown |
| **HashPort** | Hosted console (separate team): open container, upload, bind domains |

## X Layer addresses (from TapeKit README; X Layer = Base addresses)
- Processor factory `0x1f09DAeFA827f02CBb40967cc91b259763760761`
- Container opener `0x536adD8F30f03b69f6fbF29d425A816A0dC50106`
- SiteRegistry `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6`
- DomainBinding `0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9`
- Example OrderGuard processor (Fusebox): `0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355`

## Publishing a DeWEB site
1. Own a circuit; open its container (opener contract / HashPort).
2. Static folder, `index.html` root, relative paths, no external https refs.
3. `putFile(container, path, contentType, sha256, firstChunk≤24,000B)` then `appendChunk(...)`; max 350 chunks (8.4 MB)/file. `setFallback` for SPA; `removeFile` to delete.
4. Test: `npm run dev:viewer` / `npm run dev:gateway` in TapeKit.
5. Activate: `DomainBinding.bind(name, container, months)` paying fee (BSC: 0.08 BNB/30d; X Layer price unknown).

## Reference architecture: Fusebox (AI-agent wallet)
Agent calls `pay()` → wallet builds inputs from its state → each "fuse" circuit evaluated on processor → any "no" blocks → `Decision` event logged → `FuseRegistry.charge()` splits fee 90% circuit-NFT holder / 10% protocol. DeWEB front end in a circuit container; blocked payments posted to TapeSend inbox. Monetization = per-evaluation fees to circuit owners — a good pattern for the "why would users pay" criterion.

## Open gaps to check
TapeKit `GUIDE.md`, builder's guide X article (paywalled), tapeout.net docs, X Layer fee/payment token, FabX/TapeCode/PoD.
