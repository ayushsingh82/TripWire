import Link from "next/link";
import { TripwireMark } from "./logo";

/** Slim cream nav for inner pages (the landing page has the hero's own nav). */
export function SiteNav() {
  return (
    <nav className="sn">
      <Link href="/" className="hx-logo" style={{ fontSize: 24 }}>
        <TripwireMark />
        tripwire
      </Link>
      <div className="sn-links">
        <Link href="/#how">How it works</Link>
        <Link href="/#guards">Guards</Link>
        <Link href="/#agents">For agents</Link>
        <Link href="/app" className="hx-join sn-btn">Open app</Link>
      </div>
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className="sf">
      <div className="sf-in">
        <div className="sf-brand">
          <Link href="/" className="hx-logo" style={{ fontSize: 24 }}>
            <TripwireMark />
            tripwire
          </Link>
          <p>Onchain guardrails for AI agents and swaps. TapeOut circuits on X Layer decide; the rule author earns per check.</p>
        </div>
        <div>
          <h4>Product</h4>
          <Link href="/app">Open app</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/#guards">Guards</Link>
          <Link href="/#agents">MCP for agents</Link>
        </div>
        <div>
          <h4>Learn</h4>
          <Link href="/#proof">Proof</Link>
          <Link href="/#compare">Compare</Link>
          <Link href="/#faq">FAQ</Link>
        </div>
        <div>
          <h4>Build</h4>
          <a href="https://web3.okx.com/xlayer/build-x-series">Build X hackathon</a>
          <a href="https://x.com/TapeOutWorld">TapeOut</a>
          <a href="https://github.com/TapeOutProtocol/TapeKit">TapeKit</a>
        </div>
      </div>
      <p className="sf-note">Tripwire is early, unaudited hackathon software and is not deployed to mainnet yet. Partner names belong to their respective owners and are used only to identify the ecosystem Tripwire is built on.</p>
      <div className="sf-giant" aria-hidden>tripwire</div>
    </footer>
  );
}
