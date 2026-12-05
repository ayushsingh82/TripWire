import Link from "next/link";
import { CandyIcon } from "./candy";
import { SiteFooter } from "./chrome";
import Hero from "./Hero";

const BUILT_ON = ["X Layer", "TapeOut circuits", "OrderGuard processor", "DeWEB", "TapeKit", "USDT0", "MCP"];

const PROBLEMS = [
  { t: "The prompt is the only guardrail", d: "An agent's limits live in a system prompt that a bad tool call or injected text can talk it out of." },
  { t: "Offchain checks can be bypassed", d: "A scanner or policy server is another service to trust, and another one to go down or be skipped." },
  { t: "Rules nobody can audit", d: "Spending logic hidden in app code can change quietly. A circuit NFT's logic is public and fixed." },
  { t: "Safe rules are rebuilt from scratch", d: "Every wallet and dapp rewrites the same caps and allowlists. Nobody gets paid for writing a good one." },
];

const STEPS = [
  { kind: 2 as const, t: "Compose", d: "Pick guards (caps, allowlist, breaker, slippage), set the limits and name the agent wallet that is allowed to ask." },
  { kind: 0 as const, t: "Ask", d: "Before spending, the agent or wallet calls check. Over MCP it is a free dry run; onchain it records the decision." },
  { kind: 3 as const, t: "Decide", d: "Each guard is a TapeOut circuit evaluated onchain. Any no stops the action, and anything unreadable also counts as no." },
  { kind: 1 as const, t: "Earn", d: "Every evaluation pays a fee: 90% to the circuit's author, 10% to the protocol. Good rules earn their keep." },
];

const GUARDS = [
  { name: "Per-payment cap", note: "One payment may not exceed the limit", circuit: "LTE32" },
  { name: "Daily cap", note: "Total spent today, including this payment, stays under the limit", circuit: "LTE32" },
  { name: "Payee allowlist", note: "Only addresses you approved can be paid", circuit: "BIT" },
  { name: "Circuit breaker", note: "Too many blocked attempts opens the breaker", circuit: "LT32" },
  { name: "Slippage band", note: "Quoted versus minimum output stays within the allowed bps", circuit: "LTE32" },
];

const FEATURES = [
  { t: "Fails closed", d: "If a circuit reverts or returns something unexpected, the answer is no. A broken guard never lets money through." },
  { t: "Public, fixed rules", d: "Each guard is a circuit NFT on the TapeOut processor. You can read the netlist, and the logic can't be edited under you." },
  { t: "Enforced, not advised", d: "GuardedWallet only transfers if Tripwire says yes. The owner can always rescue funds; the agent can't." },
  { t: "Ownership checked", d: "A guard can only be registered by the circuit's owner, and the circuit must have the exact pinout the guard expects." },
  { t: "No wrap-around tricks", d: "Huge amounts saturate to the maximum instead of wrapping into a small number that would pass the cap." },
  { t: "Agent-ready", d: "An MCP server and a TypeScript SDK let any agent ask before it pays, and explain afterwards which guard said no." },
  { t: "Dry-run first", d: "simulateCheck answers right now at no cost and changes nothing, so agents can plan before they commit." },
  { t: "Prepaid, capped fees", d: "Owners prepay a fee balance. The protocol cut is capped at 20% in the contract." },
];

const PROOF: [string, string, string][] = [
  ["Three comparator circuits vs reference math", "Exact on 5,000 random pairs each plus edge cases", "cd circuits && node --test test/circuits.test.ts"],
  ["Policy rules (caps, allowlist, breaker, slippage, fees)", "17 unit tests incl. fuzz; huge amounts never pass", "cd contracts && forge test"],
  ["Guards against the real TapeOut processor", "4 fork tests pass with circuits taped out on a fork of X Layer", "cd contracts && forge test --match-contract TripwireFork"],
  ["Enforcing wallet", "Blocked payments move nothing; owner can always rescue", "cd contracts && forge test --match-contract GuardedWallet"],
  ["SDK end to end", "5 tests on an anvil fork", "cd sdk && pnpm test"],
  ["MCP server over stdio", "6 tests: dry-run, execute, explain, bad input", "cd mcp && pnpm test"],
];

const COMPARE: [string, string, string, string][] = [
  ["Rule can't be quietly changed", "No", "No", "Yes"],
  ["Enforced where the money moves", "No", "Sometimes", "Yes"],
  ["Fails closed", "No", "Depends", "Yes"],
  ["Works without trusting a server", "Yes", "No", "Yes"],
  ["Rule author gets paid per use", "No", "No", "Yes"],
];

const FAQ = [
  ["Does Tripwire hold funds?", "Only if you use GuardedWallet, which holds the agent's funds and can only pay when the policy allows. The owner can always withdraw. Plain Tripwire only answers allow or deny."],
  ["What does a circuit actually do?", "It's a small NAND-logic circuit minted as an NFT on the TapeOut processor. The contract scales numbers to 32 bits and the circuit compares them, for example \"spent today is at most the cap\". State such as spend and strikes lives in the contract."],
  ["What does it cost?", "A check costs gas (about 1.6M for four guards on X Layer) plus the guard fees, which the policy owner prepays. Taping out all three circuits costs about 0.045 OKB once."],
  ["Is it on mainnet?", "Not yet. Everything is tested on forks of X Layer against the real processor, and the deploy script is ready."],
  ["Is it audited?", "No. It's early hackathon software. Try it with small amounts first."],
  ["How is it different from Fusebox or ExitProof?", "Those are single products. Tripwire is a shared set of composable guards you can call from any contract or agent over an SDK or MCP, with an enforcing wallet."],
];

export default function Landing() {
  return (
    <div className="site">
      <Hero />

      <main className="wrap">
        <section className="band" aria-label="Built on">
          <div className="label">Built on</div>
          <div className="band-row">
            {BUILT_ON.map((b) => (
              <span className="band-item" key={b}>{b}</span>
            ))}
          </div>
        </section>

        <section className="sec two">
          <div>
            <div className="label">The problem</div>
            <h2 className="big">A wallet for an agent. A prompt for a guardrail.</h2>
            <p className="soft">Agents can already pay and swap. The rules that should stop a bad payment need to live where the money moves.</p>
          </div>
          <div className="stack-cards">
            {PROBLEMS.map((i) => (
              <div className="plain-card" key={i.t}>
                <b>{i.t}</b>
                <p>{i.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="sec" id="how">
          <div className="label">How it works</div>
          <h2 className="big">Four steps from rule to receipt</h2>
          <div className="tiles">
            {STEPS.map((s, i) => (
              <div className={`tile t${s.kind}`} key={s.t}>
                <div className="tile-grain" />
                <CandyIcon kind={s.kind} size={84} />
                <span className="tile-n">0{i + 1}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="sec" id="guards">
          <div className="label">Guards</div>
          <h2 className="big">Five rules, three circuits</h2>
          <div className="list">
            {GUARDS.map((g) => (
              <div className="list-row" key={g.name}>
                <div className="grow">
                  <b>{g.name}</b>
                  <span className="mono">{g.note}</span>
                </div>
                <span className="pill pill-ok">{g.circuit}</span>
              </div>
            ))}
          </div>
          <p className="fine">Circuits are taped out on the OrderGuard processor 0x57F3…a355 on X Layer. Anyone can mint a circuit and register it as a guard.</p>
        </section>

        <section className="sec" id="security">
          <div className="label">Security</div>
          <h2 className="big">Built so a confused agent can&apos;t spend its way out</h2>
          <div className="feat-grid">
            {FEATURES.map((f, i) => (
              <div className="feat" key={f.t}>
                <CandyIcon kind={(i % 4) as 0 | 1 | 2 | 3} size={52} />
                <h3>{f.t}</h3>
                <p>{f.d}</p>
              </div>
            ))}
          </div>
          <div className="term">
            <div className="term-bar"><i /><i /><i /><span>check_action</span></div>
            <pre>{`agent asks:  pay 25 USDT0 to 0xBEEF…   (per-payment cap 20)

Tripwire: BLOCKED
  PASS   guard #0 PayeeAllowlist  - payee is approved
  BLOCK  guard #1 PerPaymentCap   - a single payment must not
                                    exceed the per-payment cap`}</pre>
          </div>
        </section>

        <section className="sec" id="agents">
          <div className="label">For agents</div>
          <h2 className="big">Ask before you spend.</h2>
          <div className="take-grid">
            <div className="plain-card">
              <b>MCP server</b>
              <p>list_guards, get_policy, check_action and explain_decision. Dry-run by default; execute records the decision onchain.</p>
              <Link className="take-link" href="/app">See policies →</Link>
            </div>
            <div className="plain-card">
              <b>TypeScript SDK</b>
              <p>Create policies, deposit fees, check actions and read the decision log with viem.</p>
            </div>
            <div className="plain-card">
              <b>GuardedWallet</b>
              <p>A wallet that only pays when the policy allows. Point your agent at it instead of a plain key.</p>
            </div>
          </div>
        </section>

        <section className="sec" id="compare">
          <div className="label">Why not the usual fallback</div>
          <h2 className="big">A system prompt is not a guardrail.</h2>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr><th></th><th>Prompt rules</th><th>Offchain scanner</th><th>Tripwire</th></tr>
              </thead>
              <tbody>
                {COMPARE.map((r) => (
                  <tr key={r[0]}>
                    <th scope="row">{r[0]}</th><td>{r[1]}</td><td>{r[2]}</td><td className="us">{r[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="sec" id="proof">
          <div className="label">Proof</div>
          <h2 className="big">Check it yourself.</h2>
          <p className="soft">Every claim has a command.</p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>We tried</th><th>Result</th><th>Run</th></tr></thead>
              <tbody>
                {PROOF.map((r) => (
                  <tr key={r[0]}><td>{r[0]}</td><td className="us">{r[1]}</td><td><code>{r[2]}</code></td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fine">Not proven yet: a mainnet deployment, a third-party audit, and a swap router with live quotes.</p>
        </section>

        <section className="sec two" id="faq">
          <div>
            <div className="label">Questions</div>
            <h2 className="big">Plain answers</h2>
            <p className="soft">Try it in the <Link href="/app">app</Link>.</p>
          </div>
          <div className="faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="cta2">
          <div className="tile-grain" />
          <h2>Set the rules before it spends.</h2>
          <p>Compose a policy, point your agent at it, and watch every decision land in the log.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link className="btn2" href="/app">Open the app</Link>
            <Link className="btn2" href="#how">How it works</Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
