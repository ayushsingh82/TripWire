"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CandyIcon, TINTS } from "../candy";
import { TripwireMark } from "../logo";
import { DEPLOYMENTS } from "@/lib/deployments";

const T = DEPLOYMENTS.testnet;
const short = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;

type Slide = { tone: "yellow" | "orange" | "green" | "pink" | "cream" | "night"; label?: string; body: ReactNode };

const Big = ({ children, size = 112 }: { children: ReactNode; size?: number }) => <h1 className="dk-big" style={{ fontSize: size }}>{children}</h1>;

const SLIDES: Slide[] = [
  {
    tone: "yellow",
    body: (
      <div className="dk-title">
        <div className="dk-title-h">
          <span className="dk-title-row"><CandyIcon kind={2} size={170} /> Cap</span>
          <span>every payment</span>
        </div>
        <p className="dk-lede">Tripwire: onchain guardrails for AI agents on X Layer.<br />You set the limits. TapeOut circuits enforce them.</p>
        <div className="dk-chips"><span>X Layer</span><span>TapeOut circuits</span><span>MCP + SDK</span><span>Live on testnet</span></div>
      </div>
    ),
  },
  {
    tone: "cream",
    label: "The problem",
    body: (
      <div className="dk-split">
        <div>
          <Big>A wallet for an agent. A prompt for a guardrail.</Big>
          <p className="dk-p">Agents can already pay and swap. The rules that should stop a bad payment still live in places that can be ignored, bypassed or quietly changed.</p>
        </div>
        <div className="dk-cards">
          {[
            ["The prompt is the only guardrail", "A bad tool call or injected text can talk an agent out of its limits."],
            ["Offchain checks can be bypassed", "A policy server is another service to trust, and another one to go down."],
            ["Rules nobody can audit", "Spending logic hidden in app code can change without anyone noticing."],
            ["Safe rules are rebuilt from scratch", "Every wallet rewrites the same caps. Nobody gets paid for a good one."],
          ].map(([t, d]) => <div className="dk-card" key={t}><b>{t}</b><span>{d}</span></div>)}
        </div>
      </div>
    ),
  },
  {
    tone: "orange",
    label: "Who it's for",
    body: (
      <>
        <Big>Anyone who lets software spend money.</Big>
        <div className="dk-grid3">
          {[
            [0, "Agent builders", "Teams giving agents wallets through OKX Agentic Wallet, x402 or MCP, who need hard spending limits."],
            [1, "Wallets and dapps on X Layer", "Drop-in payment and swap protection through one contract call or the TypeScript SDK."],
            [3, "Circuit authors", "Builders who write a good rule once, mint it as a circuit, and earn every time it is used."],
          ].map(([k, t, d]) => (
            <div className="dk-tile" key={t as string}><CandyIcon kind={k as 0 | 1 | 3} size={84} /><b>{t}</b><span>{d}</span></div>
          ))}
        </div>
      </>
    ),
  },
  {
    tone: "green",
    label: "The solution",
    body: (
      <>
        <Big>Set the rules before it spends.</Big>
        <p className="dk-p wide">Before an agent pays, Tripwire asks a public circuit whether the payment is allowed. If the answer is no, the wallet contract refuses to send it.</p>
        <div className="dk-grid3">
          {[
            ["Public, fixed rules", "Each guard is a TapeOut NAND circuit minted as an NFT. Anyone can read it; nobody can edit it."],
            ["Enforced, not advised", "GuardedWallet only transfers when Tripwire says yes. A broken guard fails closed."],
            ["Agent-ready", "An MCP server and a viem SDK let any agent check an action, dry run first, then explain the verdict."],
          ].map(([t, d]) => <div className="dk-tile plain" key={t}><b>{t}</b><span>{d}</span></div>)}
        </div>
      </>
    ),
  },
  {
    tone: "cream",
    label: "How it works",
    body: (
      <>
        <Big>Four steps from rule to receipt.</Big>
        <div className="dk-steps">
          {[
            [2, "Compose", "Pick guards, set the limits and name the agent wallet that may ask."],
            [0, "Ask", "Before spending, the agent calls check. Over MCP it is a free dry run."],
            [3, "Decide", "Each guard runs as a TapeOut circuit onchain. Any no stops the action."],
            [1, "Earn", "Every check pays a fee: 90% to the circuit author, 10% to the protocol."],
          ].map(([k, t, d], i) => (
            <div className={`dk-step s${k}`} key={t as string}>
              <div className="dk-step-top"><CandyIcon kind={k as 0 | 1 | 2 | 3} size={72} /><span>0{i + 1}</span></div>
              <b>{t}</b><span>{d}</span>
            </div>
          ))}
        </div>
        <div className="dk-flow mono">agent ──MCP/SDK──▶ Tripwire.check ──▶ TapeOut processor ──▶ allow / block ──▶ GuardedWallet</div>
      </>
    ),
  },
  {
    tone: "pink",
    label: "Guards",
    body: (
      <div className="dk-split">
        <div>
          <Big>Five rules. Three circuits.</Big>
          <p className="dk-p">The contract scales values to 32 bits; NAND-logic circuits compare them. State such as spend and strikes stays in the contract.</p>
          <div className="dk-stats">
            <div><b>~1.6M</b><span>gas per 4-guard check</span></div>
            <div><b>0.045 OKB</b><span>to tape out all three</span></div>
          </div>
        </div>
        <div className="dk-table">
          {[
            ["Per-payment cap", "One payment may not exceed the limit", "LTE32"],
            ["Daily cap", "Total spent today stays under the limit", "LTE32"],
            ["Payee allowlist", "Only approved addresses can be paid", "BIT"],
            ["Circuit breaker", "Too many blocked attempts halts the agent", "LT32"],
            ["Slippage band", "Swap output stays within the allowed bps", "LTE32"],
          ].map(([n, d, c]) => <div className="dk-row" key={n}><div><b>{n}</b><span>{d}</span></div><em>{c}</em></div>)}
        </div>
      </div>
    ),
  },
  {
    tone: "night",
    label: "Live on X Layer testnet",
    body: (
      <div className="dk-split">
        <div>
          <Big>Six payments. Three blocked.</Big>
          <p className="dk-p">Policy #0: approved payees only, 20 per payment, 50 per day, breaker at 3 strikes. The agent paid through its GuardedWallet, starting with 100.</p>
          <div className="dk-addr mono">
            <div><span>Tripwire</span>{short(T.tripwire)}</div>
            <div><span>GuardedWallet</span>{short(T.demo.guardedWallet)}</div>
            <div><span>Circuits</span>LTE32 #1 · LT32 #2 · BIT #3</div>
          </div>
        </div>
        <div className="dk-term mono">
          {[
            [true, "pay 10 to approved payee"],
            [false, "pay 25 · over the per-payment cap"],
            [false, "pay 5 to an unknown address"],
            [true, "pay 20 to approved payee"],
            [true, "pay 20 · reaches the 50 daily cap"],
            [false, "pay 1 · over the daily cap"],
          ].map(([ok, t], i) => <div key={i}><em className={ok ? "ok" : "bad"}>{ok ? "ALLOW" : "BLOCK"}</em>{t as string}</div>)}
          <div className="dim">wallet 100 → 50 · payee received 50</div>
        </div>
      </div>
    ),
  },
  {
    tone: "cream",
    label: "Why onchain",
    body: (
      <>
        <Big>A system prompt is not a guardrail.</Big>
        <div className="dk-compare">
          <div className="dk-cmp-row head"><span /><span>Prompt rules</span><span>Offchain scanner</span><span className="us">Tripwire</span></div>
          {[
            ["Rule can't be quietly changed", "No", "No", "Yes"],
            ["Enforced where the money moves", "No", "Sometimes", "Yes"],
            ["Fails closed", "No", "Depends", "Yes"],
            ["Works without trusting a server", "Yes", "No", "Yes"],
            ["Rule author gets paid per use", "No", "No", "Yes"],
          ].map((r) => <div className="dk-cmp-row" key={r[0]}><span>{r[0]}</span><span>{r[1]}</span><span>{r[2]}</span><span className="us">{r[3]}</span></div>)}
        </div>
      </>
    ),
  },
  {
    tone: "yellow",
    label: "Business model",
    body: (
      <div className="dk-split">
        <div>
          <Big>Good rules earn their keep.</Big>
          <p className="dk-p">Policy owners prepay a fee balance. Every check pays the guards it uses, so authors are paid to write rules people trust, and the library grows.</p>
        </div>
        <div className="dk-money">
          <div className="dk-pie"><div><b>90%</b><span>circuit author</span></div><div><b>10%</b><span>protocol</span></div></div>
          <ul>
            <li><b>Per-check fees</b> in USDT0, prepaid, protocol cut capped at 20% in the contract</li>
            <li><b>Sticky usage</b>: once limits are set, every transaction runs through them</li>
            <li><b>Next:</b> guarded swap router fee and a pro tier with alerts and audit export</li>
          </ul>
        </div>
      </div>
    ),
  },
  {
    tone: "green",
    label: "What we built",
    body: (
      <>
        <Big>Shipped and tested end to end.</Big>
        <div className="dk-kpis">
          {[["51", "Foundry tests", "incl. invariants and mainnet-fork tests on the real processor"], ["5", "circuit tests", "exact on 5,000 random pairs each"], ["11", "SDK end-to-end", "on a mainnet fork and a local chain"], ["6", "MCP tests", "dry run, execute, explain, bad input"]].map(([n, t, d]) => (
            <div key={t}><b>{n}</b><strong>{t}</strong><span>{d}</span></div>
          ))}
        </div>
        <div className="dk-chips dark"><span>Tripwire + GuardedWallet contracts</span><span>3 NAND circuits</span><span>viem SDK</span><span>MCP server</span><span>Dashboard</span><span>Live testnet deployment</span></div>
      </>
    ),
  },
  {
    tone: "orange",
    label: "Vision",
    body: (
      <div className="dk-vision">
        <Big size={128}>Every agent that touches money, guarded by rules anyone can read.</Big>
        <div className="dk-grid3">
          {[
            [2, "Safety as a public good", "The best spending rules are written once, published as circuits, and shared by every wallet and agent."],
            [1, "Authors paid for trust", "The people who write good guards earn every time an agent stays safe because of them."],
            [3, "Agents trusted with more", "When limits are enforced by the chain, people can hand agents real budgets, and sleep at night."],
          ].map(([k, t, d]) => (
            <div className="dk-tile" key={t as string}><CandyIcon kind={k as 1 | 2 | 3} size={72} /><b>{t}</b><span>{d}</span></div>
          ))}
        </div>
        <div className="dk-close">
          <p>Agents get wallets. <b>Tripwire gives them limits.</b></p>
          <div className="dk-cta">
            <Link href="/app" className="dk-btn fill">Open the app</Link>
            <a href="https://github.com/ayushsingh82/TripWire" className="dk-btn">GitHub</a>
          </div>
        </div>
      </div>
    ),
  },
];

export default function Pitch() {
  const [i, setI] = useState(0);
  const [scale, setScale] = useState(1);
  const n = SLIDES.length;
  const go = useCallback((d: number) => setI((x) => Math.min(n - 1, Math.max(0, x + d))), [n]);

  useEffect(() => { document.title = "Tripwire: pitch"; }, []);

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [n]);

  const fromHash = useRef(false);
  useEffect(() => {
    if (!fromHash.current) {
      fromHash.current = true;
      const h = Number(location.hash.slice(1));
      if (h >= 1 && h <= n && h - 1 !== i) { setI(h - 1); return; }
    }
    history.replaceState(null, "", `#${i + 1}`);
    const key = (e: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(1); }
      if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); go(-1); }
      if (e.key === "Home") setI(0);
      if (e.key === "End") setI(n - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [i, go, n]);

  return (
    <div className="dk">
      <div className="dk-stage" style={{ transform: `translate(-50%, -50%) scale(${scale})` } as CSSProperties}>
        {SLIDES.map((s, k) => (
          <section key={k} className={`dk-slide t-${s.tone} ${k === i ? "on" : ""}`} aria-hidden={k !== i} style={{ "--tint": TINTS[k % 4] } as CSSProperties}>
            <div className="dk-grain" />
            <header className="dk-head">
              <span className="dk-logo"><TripwireMark tone={s.tone === "night" ? "light" : "dark"} />tripwire</span>
              {s.label && <span className="dk-label">{s.label}</span>}
              <span className="dk-num">{String(k + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</span>
            </header>
            <div className="dk-body">{s.body}</div>
          </section>
        ))}
      </div>
      <div className="dk-bar"><div style={{ width: `${((i + 1) / n) * 100}%` }} /></div>
      <button className="dk-nav prev" aria-label="Previous slide" onClick={() => go(-1)} disabled={i === 0}>‹</button>
      <button className="dk-nav next" aria-label="Next slide" onClick={() => go(1)} disabled={i === n - 1}>›</button>
    </div>
  );
}
