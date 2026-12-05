"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { createPublicClient, createWalletClient, custom, http, parseEventLogs, formatUnits, parseUnits, isAddress, erc20Abi, type Address } from "viem";
import { tripwireAbi } from "@/lib/abi";
import { DEPLOYMENTS } from "@/lib/deployments";
import { TripwireMark } from "../logo";

const KINDS = ["DailyCap", "PerPaymentCap", "PayeeAllowlist", "Breaker", "SlippageBand"] as const;
const KIND_INFO: Record<string, { desc: string; param: string | null; circuit: string }> = {
  DailyCap: { desc: "Caps the total an agent can spend per day.", param: "Max total per day (units)", circuit: "LTE32" },
  PerPaymentCap: { desc: "Caps the size of any single payment.", param: "Max per payment (units)", circuit: "LTE32" },
  PayeeAllowlist: { desc: "Only approved addresses can be paid.", param: null, circuit: "BIT" },
  Breaker: { desc: "Halts the agent after repeated blocked actions.", param: "Max strikes", circuit: "LT32" },
  SlippageBand: { desc: "Rejects swaps beyond a slippage limit.", param: "Max slippage (bps)", circuit: "LTE32" },
};
const NETS = {
  testnet: { id: 1952, name: "X Layer Testnet", rpc: "https://testrpc.xlayer.tech", hex: "0x7a0" },
  mainnet: { id: 196, name: "X Layer", rpc: "https://rpc.xlayer.tech", hex: "0xc4" },
} as const;
type Net = keyof typeof NETS;
const EXPLORER: Record<Net, string> = { testnet: "https://www.oklink.com/xlayer-test", mainnet: "https://www.oklink.com/xlayer" };
const chainOf = (n: Net) => ({ id: NETS[n].id, name: NETS[n].name, nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 }, rpcUrls: { default: { http: [NETS[n].rpc] } } }) as const;
const DEFAULT_ADDR: Record<"testnet" | "mainnet", string> = { testnet: DEPLOYMENTS.testnet.tripwire, mainnet: "" };
const short = (a: string, h = 6, t = 4) => `${a.slice(0, h)}…${a.slice(-t)}`;
const errText = (e: unknown) => (e as Error).message.split("\n")[0];

type Guard = { id: number; author: Address; circuitId: bigint; kind: number; fee: bigint; active: boolean };
type Section = "overview" | "guards" | "policies" | "decisions" | "settings";
type Toast = { kind: "ok" | "bad" | "info"; text: string; tx?: string } | null;

/* ---------- Icons ---------- */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Ico = ({ children, size = 18 }: { children: ReactNode; size?: number }) => (
  <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden {...P}>{children}</svg>
);
const IOverview = () => <Ico><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></Ico>;
const IShield = () => <Ico><path d="M12 3l8 3v6c0 5-3.5 8.5-8 9.5C7.5 20.5 4 17 4 12V6z" /><path d="M9 12l2 2 4-4" /></Ico>;
const ILayers = () => <Ico><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></Ico>;
const IActivity = () => <Ico><path d="M3 12h4l3-8 4 16 3-8h4" /></Ico>;
const IGear = () => <Ico><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" /></Ico>;
const IWallet = () => <Ico size={16}><path d="M3 7a2 2 0 012-2h13v4" /><path d="M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2z" /><circle cx="16" cy="14.5" r="1.2" /></Ico>;
const IExt = () => <Ico size={14}><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" /></Ico>;
const IBack = () => <Ico size={16}><path d="M15 18l-6-6 6-6" /></Ico>;
const IRefresh = () => <Ico size={16}><path d="M20 11a8 8 0 10-2.3 5.7" /><path d="M20 4v7h-7" /></Ico>;
const ICheck = () => <Ico size={14}><path d="M5 12l5 5 9-10" /></Ico>;

const NAV: { id: Section; label: string; icon: () => ReactNode; sub: string }[] = [
  { id: "overview", label: "Overview", icon: IOverview, sub: "Your deployment at a glance." },
  { id: "guards", label: "Guards", icon: IShield, sub: "TapeOut-circuit rules registered on this deployment." },
  { id: "policies", label: "Policies", icon: ILayers, sub: "Combine guards into a policy for an agent, then fund and manage it." },
  { id: "decisions", label: "Decisions", icon: IActivity, sub: "Every allow and block, as recorded onchain." },
  { id: "settings", label: "Settings", icon: IGear, sub: "Network, contract address and RPC endpoint." },
];

export default function AppPage() {
  const [section, setSectionState] = useState<Section>("overview");
  const setSection = (sec: Section) => { setSectionState(sec); history.replaceState(null, "", `#${sec}`); };
  useEffect(() => {
    const fromHash = () => { const h = location.hash.slice(1); if (NAV.some((n) => n.id === h)) setSectionState(h as Section); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  const [addr, setAddr] = useState("");
  const [net, setNet] = useState<Net>("testnet");
  const [rpc, setRpc] = useState<string>(NETS.testnet.rpc);
  const [guards, setGuards] = useState<Guard[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState<Toast>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [decimals, setDecimals] = useState(6);
  const [walletChain, setWalletChain] = useState<string | null>(null);
  const [policyId, setPolicyId] = useState("0");
  const [policy, setPolicy] = useState<any>(null);
  const [log, setLog] = useState<any[]>([]);
  const [filter, setFilter] = useState<"all" | "allow" | "block">("all");
  const [acct, setAcct] = useState<Address | null>(null);
  // composer
  const [consumer, setConsumer] = useState("");
  const [unit, setUnit] = useState("10000");
  const [picked, setPicked] = useState<Record<number, string>>({});
  const [payee, setPayee] = useState("");
  const [dep, setDep] = useState("1");

  useEffect(() => {
    const n = (localStorage.getItem("tw.net") as Net) || "testnet";
    setNet(n);
    setAddr(localStorage.getItem(`tw.addr.${n}`) || DEFAULT_ADDR[n]);
    setRpc(localStorage.getItem(`tw.rpc.${n}`) ?? NETS[n].rpc);
  }, []);

  useEffect(() => {
    const eth = (window as any).ethereum;
    if (!eth?.on) return;
    const h = (c: string) => setWalletChain(c);
    eth.on("chainChanged", h);
    return () => eth.removeListener?.("chainChanged", h);
  }, []);

  const autoLoaded = useRef(false);
  useEffect(() => {
    if (autoLoaded.current || !isAddress(addr)) return;
    autoLoaded.current = true;
    loadGuards(true).then(() => loadPolicy(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addr]);

  const pub = useMemo(() => createPublicClient({ chain: { ...chainOf(net), rpcUrls: { default: { http: [rpc] } } }, transport: http(rpc) }), [rpc, net]);
  const ok = isAddress(addr);
  const say = (kind: "ok" | "bad" | "info", text: string, tx?: string) => setToast({ kind, text, tx });

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try { await fn(); } finally { setBusy(null); }
  }

  function pickNet(n: Net) {
    setNet(n);
    setAddr(localStorage.getItem(`tw.addr.${n}`) || DEFAULT_ADDR[n]);
    setRpc(localStorage.getItem(`tw.rpc.${n}`) ?? NETS[n].rpc);
    setGuards([]); setPolicy(null); setLog([]); setToast(null); setLoaded(false);
  }

  const loadGuards = (quiet = false) => run("load", async () => {
    if (!ok) return;
    localStorage.setItem("tw.net", net); localStorage.setItem(`tw.addr.${net}`, addr); localStorage.setItem(`tw.rpc.${net}`, rpc);
    try {
      const n = Number(await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "guardCount" }));
      const gs = await Promise.all(Array.from({ length: n }, async (_, i) => {
        const [author, circuitId, kind, fee, active] = await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "guards", args: [BigInt(i)] });
        return { id: i, author, circuitId, kind, fee, active } as Guard;
      }));
      setGuards(gs); setLoaded(true);
      try {
        const token = await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "feeToken" });
        setDecimals(Number(await pub.readContract({ address: token, abi: erc20Abi, functionName: "decimals" })));
      } catch { setDecimals(6); }
      if (!quiet) say("ok", `Loaded ${gs.length} guard${gs.length === 1 ? "" : "s"} from ${NETS[net].name}.`);
    } catch (e) { setLoaded(false); say("bad", `Couldn't load the deployment: ${errText(e)}`); }
  });

  const loadPolicy = (quiet = false) => run("policy", async () => {
    try {
      const [owner, cons, u, balance, spentToday, strikes, guardIds, params] = await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "getPolicy", args: [BigInt(policyId)] });
      setPolicy({ id: policyId, owner, consumer: cons, unit: u, balance, spentToday, strikes, guardIds, params });
      // decisions: scan last 2000 blocks in 100-block windows (X Layer RPC limit)
      const latest = await pub.getBlockNumber({ cacheTime: 0 });
      const rows: any[] = [];
      const windows: [bigint, bigint][] = [];
      for (let from = latest > 2000n ? latest - 2000n : 0n; from <= latest; from += 100n) windows.push([from, from + 99n < latest ? from + 99n : latest]);
      for (let i = 0; i < windows.length; i += 7) {
        const batch = await Promise.all(windows.slice(i, i + 7).map(([from, to]) =>
          pub.getContractEvents({ address: addr as Address, abi: tripwireAbi, eventName: "Checked", args: { policyId: BigInt(policyId) }, fromBlock: from, toBlock: to })));
        for (const logs of batch) rows.push(...logs.map((l) => ({ block: l.blockNumber, allowed: l.args.allowed, payee: l.args.payee, amount: l.args.amount, tx: l.transactionHash })));
      }
      // Seeded demo decisions on the default deployment are older than the scan window; read their receipts directly.
      const demo = DEPLOYMENTS.testnet.demo;
      if (net === "testnet" && addr.toLowerCase() === DEPLOYMENTS.testnet.tripwire.toLowerCase() && policyId === demo.policyId) {
        const rcpts = await Promise.all(demo.txs.map((hash) => pub.getTransactionReceipt({ hash }).catch(() => null)));
        for (const r of rcpts) {
          if (!r) continue;
          const evs = parseEventLogs({ abi: tripwireAbi, logs: r.logs.filter((l) => l.address.toLowerCase() === addr.toLowerCase()), eventName: "Checked" });
          for (const ev of evs) if (!rows.some((x) => x.tx === r.transactionHash)) rows.push({ block: r.blockNumber, allowed: ev.args.allowed, payee: ev.args.payee, amount: ev.args.amount, tx: r.transactionHash });
        }
      }
      rows.sort((a, b) => (a.block === b.block ? 0 : a.block > b.block ? 1 : -1));
      setLog(rows.reverse());
      if (!quiet) say("ok", `Loaded policy #${policyId} with ${rows.length} recent decision${rows.length === 1 ? "" : "s"}.`);
    } catch (e) { setPolicy(null); setLog([]); say("bad", `Couldn't load policy #${policyId}: ${errText(e)}`); }
  });

  async function connect() {
    const eth = (window as any).ethereum;
    if (!eth) return say("bad", "No browser wallet found. Install one, such as OKX Wallet or MetaMask.");
    try {
      const [a] = await eth.request({ method: "eth_requestAccounts" });
      try { await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: NETS[net].hex }] }); } catch {}
      setAcct(a);
      setWalletChain(await eth.request({ method: "eth_chainId" }));
    } catch (e) { say("bad", `Wallet connection failed: ${errText(e)}`); }
  }

  const wrongChain = acct && walletChain && walletChain.toLowerCase() !== NETS[net].hex;
  const wallet = () => createWalletClient({ account: acct!, chain: chainOf(net), transport: custom((window as any).ethereum) });
  const done = async (hash: `0x${string}`, text: string) => { await pub.waitForTransactionReceipt({ hash }); say("ok", text, hash); };

  const createPolicy = () => run("create", async () => {
    if (!acct) return say("bad", "Connect your wallet first.");
    const entries = Object.entries(picked);
    if (!entries.length) return say("bad", "Pick at least one guard.");
    if (!isAddress(consumer)) return say("bad", "Enter a valid consumer address.");
    try {
      const hash = await wallet().writeContract({ address: addr as Address, abi: tripwireAbi, functionName: "createPolicy", args: [consumer as Address, BigInt(unit), entries.map(([id]) => BigInt(id)), entries.map(([, p]) => Number(p || 0))] });
      const r = await pub.waitForTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: tripwireAbi, logs: r.logs, eventName: "PolicyCreated" });
      setPolicyId(String(ev.args.policyId));
      say("ok", `Created policy #${ev.args.policyId}.`, hash);
    } catch (e) { say("bad", `Couldn't create the policy: ${errText(e)}`); }
  });

  const allow = () => run("allow", async () => {
    if (!acct) return say("bad", "Connect your wallet first.");
    if (!isAddress(payee)) return say("bad", "Enter a valid payee address.");
    try { const h = await wallet().writeContract({ address: addr as Address, abi: tripwireAbi, functionName: "setAllowed", args: [BigInt(policyId), payee as Address, true] }); await done(h, `Payee ${short(payee)} is now allowed on policy #${policyId}.`); }
    catch (e) { say("bad", `Couldn't allow the payee: ${errText(e)}`); }
  });

  const deposit = () => run("deposit", async () => {
    if (!acct) return say("bad", "Connect your wallet first.");
    try {
      const w = wallet();
      const token = await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "feeToken" });
      const amt = parseUnits(dep, decimals);
      let h = await w.writeContract({ address: token, abi: erc20Abi, functionName: "approve", args: [addr as Address, amt] });
      await pub.waitForTransactionReceipt({ hash: h });
      h = await w.writeContract({ address: addr as Address, abi: tripwireAbi, functionName: "deposit", args: [BigInt(policyId), amt] });
      await done(h, `Deposited ${dep} to policy #${policyId}.`);
    } catch (e) { say("bad", `Deposit failed: ${errText(e)}`); }
  });

  const active = guards.filter((g) => g.active);
  const allows = log.filter((r) => r.allowed).length;
  const blocks = log.length - allows;
  const feePerCheck = Object.keys(picked).reduce((s, id) => s + (guards[Number(id)]?.fee ?? 0n), 0n);
  const shown = log.filter((r) => filter === "all" || (filter === "allow" ? r.allowed : !r.allowed));
  const current = NAV.find((n) => n.id === section)!;

  /* ---------- Shared pieces ---------- */
  const NeedDeployment = () => (
    <div className="empty">
      <div className="empty-ico"><IGear /></div>
      <h3>No deployment loaded</h3>
      <p className="muted small">Add a Tripwire contract address in Settings to load its guards and policies.</p>
      <button className="btn primary" onClick={() => setSection("settings")}>Open settings</button>
    </div>
  );

  const DecisionTable = ({ rows }: { rows: any[] }) => (
    <table className="pos">
      <thead><tr><th>Block</th><th>Verdict</th><th>Payee</th><th className="amt">Amount</th><th className="amt">Tx</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.tx}>
            <td className="mono">{String(r.block)}</td>
            <td><span className={`chip ${r.allowed ? "ok-chip" : "bad-chip"}`}>{r.allowed ? "Allowed" : "Blocked"}</span></td>
            <td className="mono muted">{short(r.payee, 10, 6)}</td>
            <td className="amt mono">{formatUnits(r.amount, decimals)}</td>
            <td className="amt"><a className="tx-link" href={`${EXPLORER[net]}/tx/${r.tx}`} target="_blank" rel="noreferrer">{short(r.tx)} <IExt /></a></td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  /* ---------- Sections ---------- */
  const overview = (
    <>
      <div className="stats">
        <div className="stat"><div className="label">Network</div><div className="stat-v sm">{NETS[net].name}</div><div className="muted small">Chain {NETS[net].id}</div></div>
        <div className="stat"><div className="label">Active guards</div><div className="stat-v">{loaded ? active.length : "–"}</div><div className="muted small">{loaded ? `${guards.length} registered` : "Not loaded"}</div></div>
        <div className="stat"><div className="label">Allowed</div><div className="stat-v ok">{policy ? allows : "–"}</div><div className="muted small">{policy ? `Policy #${policy.id}` : "No policy loaded"}</div></div>
        <div className="stat"><div className="label">Blocked</div><div className={`stat-v ${blocks ? "bad" : ""}`}>{policy ? blocks : "–"}</div><div className="muted small">{policy ? `Policy #${policy.id}` : "No policy loaded"}</div></div>
      </div>

      <div className="card">
        <div className="card-head"><h2>Get started</h2></div>
        <ol className="steps">
          <li className={loaded ? "done" : "now"}>
            <span className="n">{loaded ? <ICheck /> : 1}</span>
            <div><b>Load a deployment</b><p className="muted small">Point the app at a Tripwire contract.</p></div>
            {!loaded && <button className="btn ghost sm" onClick={() => setSection("settings")}>Settings</button>}
          </li>
          <li className={acct ? "done" : loaded ? "now" : ""}>
            <span className="n">{acct ? <ICheck /> : 2}</span>
            <div><b>Connect a wallet</b><p className="muted small">Needed to create and fund policies.</p></div>
            {!acct && <button className="btn ghost sm" onClick={connect}>Connect</button>}
          </li>
          <li className={policy ? "done" : loaded && acct ? "now" : ""}>
            <span className="n">{policy ? <ICheck /> : 3}</span>
            <div><b>Create or load a policy</b><p className="muted small">Combine guards and assign them to an agent.</p></div>
            {!policy && <button className="btn ghost sm" onClick={() => setSection("policies")}>Policies</button>}
          </li>
          <li className={log.length ? "done" : policy ? "now" : ""}>
            <span className="n">{log.length ? <ICheck /> : 4}</span>
            <div><b>Watch decisions</b><p className="muted small">Every check your agent makes shows up here.</p></div>
            <button className="btn ghost sm" onClick={() => setSection("decisions")}>Decisions</button>
          </li>
        </ol>
      </div>

      <div className="card">
        <div className="card-head between">
          <h2>Recent decisions</h2>
          {log.length > 0 && <button className="btn ghost sm" onClick={() => setSection("decisions")}>View all</button>}
        </div>
        {log.length ? <DecisionTable rows={log.slice(0, 5)} /> : <p className="muted small">Load a policy to see its latest decisions.</p>}
      </div>
    </>
  );

  const guardsView = !loaded ? <NeedDeployment /> : (
    <div className="guard-grid">
      {guards.map((g) => {
        const k = KINDS[g.kind];
        return (
          <div className={`card tight guard-card ${g.active ? "" : "off"}`} key={g.id}>
            <div className="gc-top">
              <div className="badge-icon"><IShield /></div>
              <span className={`chip ${g.active ? "ok-chip" : "warn-chip"}`}>{g.active ? "Active" : "Inactive"}</span>
            </div>
            <h3>{k} <span className="muted">#{g.id}</span></h3>
            <p className="muted small">{KIND_INFO[k]?.desc}</p>
            <dl className="kv">
              <dt>Circuit</dt><dd className="mono">#{String(g.circuitId)} · {KIND_INFO[k]?.circuit}</dd>
              <dt>Fee / check</dt><dd className="mono">{formatUnits(g.fee, decimals)}</dd>
              <dt>Author</dt><dd className="mono"><a href={`${EXPLORER[net]}/address/${g.author}`} target="_blank" rel="noreferrer">{short(g.author)}</a></dd>
            </dl>
          </div>
        );
      })}
      {!guards.length && <p className="muted">This deployment has no guards registered.</p>}
    </div>
  );

  const policiesView = !loaded ? <NeedDeployment /> : (
    <>
      <div className="split">
        <div className="card" style={{ margin: 0 }}>
          <div className="card-head"><h2>Create a policy</h2></div>
          <div className="field-grid">
            <label className="field"><span className="label">Consumer</span>
              <input className="mono-input" placeholder="Agent wallet or GuardedWallet 0x…" value={consumer} onChange={(e) => setConsumer(e.target.value)} />
            </label>
            <label className="field"><span className="label">Unit (base units)</span>
              <input className="mono-input" value={unit} onChange={(e) => setUnit(e.target.value)} title="10000 = 0.01 USDT0" />
            </label>
          </div>
          <div className="label" style={{ margin: "18px 0 8px" }}>Guards</div>
          <div className="pick-list">
            {active.map((g) => {
              const k = KINDS[g.kind];
              const on = g.id in picked;
              return (
                <div key={g.id} className={`pick ${on ? "on" : ""}`}>
                  <button className="pick-head" aria-pressed={on} onClick={() => setPicked((p) => { const n = { ...p }; if (on) delete n[g.id]; else n[g.id] = "0"; return n; })}>
                    <span className="tick">{on && <ICheck />}</span>
                    <span className="pick-name"><b>{k}</b> <span className="muted">#{g.id}</span><span className="muted small pick-desc">{KIND_INFO[k]?.desc}</span></span>
                    <span className="mono muted small">{formatUnits(g.fee, decimals)}</span>
                  </button>
                  {on && KIND_INFO[k]?.param && (
                    <label className="pick-param"><span className="small muted">{KIND_INFO[k].param}</span>
                      <input className="mono-input" value={picked[g.id]} onChange={(e) => setPicked((p) => ({ ...p, [g.id]: e.target.value }))} />
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <aside className="card summary" style={{ margin: 0 }}>
          <div className="label">Summary</div>
          <dl className="kv">
            <dt>Consumer</dt><dd className="mono">{isAddress(consumer) ? short(consumer) : "—"}</dd>
            <dt>Guards</dt><dd>{Object.keys(picked).length || "—"}</dd>
            <dt>Fee / check</dt><dd className="mono">{formatUnits(feePerCheck, decimals)}</dd>
          </dl>
          <div className="sum-list">
            {Object.entries(picked).map(([id, p]) => {
              const k = KINDS[guards[Number(id)].kind];
              return <div key={id} className="small"><b>{k}</b>{KIND_INFO[k]?.param && <span className="mono muted"> ≤ {p || 0}</span>}</div>;
            })}
          </div>
          <button className="btn lime full" onClick={createPolicy} disabled={busy === "create"}>{busy === "create" ? "Creating…" : "Create policy"}</button>
          {!acct && <p className="muted small" style={{ margin: "8px 0 0" }}>You'll need to connect a wallet.</p>}
        </aside>
      </div>

      <div className="card">
        <div className="card-head between">
          <h2>Manage a policy</h2>
          <div className="row">
            <span className="label">Policy #</span>
            <input style={{ width: 80 }} className="mono-input" value={policyId} onChange={(e) => setPolicyId(e.target.value)} />
            <button className="btn primary" onClick={() => loadPolicy()} disabled={busy === "policy"}><IRefresh />{busy === "policy" ? "Loading…" : "Load"}</button>
          </div>
        </div>
        {policy ? (
          <>
            <div className="stats">
              <div className="stat"><div className="label">Fee balance</div><div className="stat-v">{formatUnits(policy.balance, decimals)}</div></div>
              <div className="stat"><div className="label">Spent today</div><div className="stat-v">{formatUnits(policy.spentToday, decimals)}</div></div>
              <div className="stat"><div className="label">Strikes</div><div className={`stat-v ${policy.strikes ? "warn" : ""}`}>{policy.strikes}</div></div>
              <div className="stat"><div className="label">Guards</div><div className="stat-v">{policy.guardIds.length}</div></div>
            </div>
            <dl className="kv wide" style={{ marginTop: 14 }}>
              <dt>Owner</dt><dd className="mono">{policy.owner}</dd>
              <dt>Consumer</dt><dd className="mono">{policy.consumer}</dd>
              <dt>Guards</dt><dd className="row" style={{ gap: 6 }}>{policy.guardIds.map((id: bigint, i: number) => <span key={i} className="chip">{KINDS[guards[Number(id)]?.kind] ?? `#${id}`} · {String(policy.params[i])}</span>)}</dd>
            </dl>
          </>
        ) : <p className="muted small">Load a policy to see its balance, spend and guards.</p>}

        <div className="actions">
          <div className="action">
            <div><b>Allow a payee</b><p className="muted small">Used by the PayeeAllowlist guard.</p></div>
            <div className="row nowrap">
              <input className="mono-input" placeholder="0x…" value={payee} onChange={(e) => setPayee(e.target.value)} />
              <button className="btn ghost" onClick={allow} disabled={busy === "allow"}>{busy === "allow" ? "Sending…" : "Allow"}</button>
            </div>
          </div>
          <div className="action">
            <div><b>Deposit fees</b><p className="muted small">Pays guard authors for each check.</p></div>
            <div className="row nowrap">
              <input className="mono-input" value={dep} onChange={(e) => setDep(e.target.value)} />
              <button className="btn ghost" onClick={deposit} disabled={busy === "deposit"}>{busy === "deposit" ? "Sending…" : "Deposit"}</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );

  const decisionsView = !loaded ? <NeedDeployment /> : (
    <div className="card" style={{ marginTop: 0 }}>
      <div className="card-head between">
        <div className="seg">
          {(["all", "allow", "block"] as const).map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : f === "allow" ? "Allowed" : "Blocked"}
              <span className="count">{f === "all" ? log.length : f === "allow" ? allows : blocks}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <span className="label">Policy #</span>
          <input style={{ width: 80 }} className="mono-input" value={policyId} onChange={(e) => setPolicyId(e.target.value)} />
          <button className="btn primary" onClick={() => loadPolicy()} disabled={busy === "policy"}><IRefresh />{busy === "policy" ? "Loading…" : "Refresh"}</button>
        </div>
      </div>
      {shown.length ? <DecisionTable rows={shown} /> : <p className="muted small">{policy ? "No decisions in the last ~2,000 blocks." : "Load a policy to see its decisions."}</p>}
    </div>
  );

  const settingsView = (
    <div className="card" style={{ marginTop: 0 }}>
      <div className="card-head"><h2>Deployment</h2></div>
      <div className="field-grid">
        <label className="field"><span className="label">Network</span>
          <div className="seg">
            {(Object.keys(NETS) as Net[]).map((n) => (
              <button key={n} aria-pressed={net === n} onClick={() => pickNet(n)}>{n === "testnet" ? "Testnet" : "Mainnet"} <span className="muted small">{NETS[n].id}</span></button>
            ))}
          </div>
        </label>
        <label className="field"><span className="label">RPC endpoint</span>
          <input className="mono-input" value={rpc} onChange={(e) => setRpc(e.target.value)} />
        </label>
        <label className="field span2"><span className="label">Tripwire contract address</span>
          <input className="mono-input" placeholder="0x…" value={addr} onChange={(e) => setAddr(e.target.value)} />
        </label>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn primary" onClick={() => loadGuards()} disabled={!ok || busy === "load"}>{busy === "load" ? "Loading…" : loaded ? "Reload deployment" : "Load deployment"}</button>
        {addr && !ok && <span className="bad small">That isn't a valid address.</span>}
      </div>
      {net === "testnet" && (
        <div className="notice warn-notice" style={{ marginTop: 16 }}>
          <div>X Layer testnet has no TapeOut deployment, so testnet runs on <b>TapeLite</b>, a stand-in processor that runs the same circuits. The official TapeOut processor is on mainnet only.</div>
        </div>
      )}
    </div>
  );

  const views: Record<Section, ReactNode> = { overview, guards: guardsView, policies: policiesView, decisions: decisionsView, settings: settingsView };

  return (
    <div className="dash">
      <aside className="side">
        <Link href="/" className="side-brand"><TripwireMark size="34px" /><span className="side-brand-name">tripwire</span></Link>
        <div className="side-label">Workspace</div>
        <nav className="side-nav">
          {NAV.map((n) => (
            <button key={n.id} aria-pressed={section === n.id} onClick={() => setSection(n.id)}>
              <n.icon /><span>{n.label}</span>
              {n.id === "guards" && loaded && <em className="side-count">{active.length}</em>}
              {n.id === "decisions" && log.length > 0 && <em className="side-count">{log.length}</em>}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <div className="side-net">
            <span className={`dot ${loaded ? "live" : ""}`} />
            <div><div className="sn-name">{NETS[net].name}</div><div className="sn-sub mono">{loaded ? short(addr) : "No deployment"}</div></div>
          </div>
          <Link href="/" className="side-back"><IBack /> Back to site</Link>
        </div>
      </aside>

      <main className="dash-main">
        <header className="dash-top">
          <div>
            <h1 className="dash-h1">{current.label}</h1>
            <p className="muted" style={{ margin: 0 }}>{current.sub}</p>
          </div>
          <div className="row">
            <span className={`chip ${net === "testnet" ? "warn-chip" : "ok-chip"}`}>{net === "testnet" ? "Testnet" : "Mainnet"}</span>
            <button className={`btn ${acct ? "ghost" : "primary"}`} onClick={connect}><IWallet />{acct ? short(acct) : "Connect wallet"}</button>
          </div>
        </header>

        {wrongChain && <div className="notice warn-notice" style={{ marginBottom: 14 }}>Your wallet is on chain {parseInt(walletChain!, 16)}, but the app is set to {NETS[net].name} ({NETS[net].id}). Switch networks in your wallet, or click the wallet button again.</div>}
        {toast && (
          <div className={`notice ${toast.kind}-notice toast`}>
            <div style={{ flex: 1 }}>
              {toast.text}
              {toast.tx && <> <a href={`${EXPLORER[net]}/tx/${toast.tx}`} target="_blank" rel="noreferrer">View transaction <IExt /></a></>}
            </div>
            <button className="toast-x" aria-label="Dismiss" onClick={() => setToast(null)}>×</button>
          </div>
        )}

        {views[section]}
      </main>
    </div>
  );
}
