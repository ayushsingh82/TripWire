"use client";

import { useEffect, useMemo, useState } from "react";
import { createPublicClient, createWalletClient, custom, http, parseEventLogs, formatUnits, parseUnits, isAddress, erc20Abi, type Address } from "viem";
import { tripwireAbi } from "@/lib/abi";
import { SiteFooter, SiteNav } from "../chrome";

const KINDS = ["DailyCap", "PerPaymentCap", "PayeeAllowlist", "Breaker", "SlippageBand"] as const;
const HELP: Record<string, string> = {
  DailyCap: "max total per day (units)", PerPaymentCap: "max per payment (units)", PayeeAllowlist: "(no param)",
  Breaker: "max strikes", SlippageBand: "max slippage (bps)",
};
const NETS = {
  testnet: { id: 1952, name: "X Layer Testnet", rpc: "https://testrpc.xlayer.tech", hex: "0x7a0" },
  mainnet: { id: 196, name: "X Layer", rpc: "https://rpc.xlayer.tech", hex: "0xc4" },
} as const;
type Net = keyof typeof NETS;
const EXPLORER: Record<Net, string> = { testnet: "https://www.oklink.com/xlayer-test", mainnet: "https://www.oklink.com/xlayer" };
const chainOf = (n: Net) => ({ id: NETS[n].id, name: NETS[n].name, nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 }, rpcUrls: { default: { http: [NETS[n].rpc] } } }) as const;

type Guard = { id: number; author: Address; circuitId: bigint; kind: number; fee: bigint; active: boolean };

export default function Home() {
  const [addr, setAddr] = useState("");
  const [net, setNet] = useState<Net>("testnet");
  const [rpc, setRpc] = useState<string>(NETS.testnet.rpc);
  const [guards, setGuards] = useState<Guard[]>([]);
  const [msg, setMsg] = useState("");
  const [tx, setTx] = useState("");
  const [decimals, setDecimals] = useState(6);
  const [walletChain, setWalletChain] = useState<string | null>(null);
  const [policyId, setPolicyId] = useState("0");
  const [policy, setPolicy] = useState<any>(null);
  const [log, setLog] = useState<any[]>([]);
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
    setAddr(localStorage.getItem(`tw.addr.${n}`) ?? "");
    setRpc(localStorage.getItem(`tw.rpc.${n}`) ?? NETS[n].rpc);
  }, []);

  useEffect(() => {
    const eth = (window as any).ethereum;
    if (!eth?.on) return;
    const h = (c: string) => setWalletChain(c);
    eth.on("chainChanged", h);
    return () => eth.removeListener?.("chainChanged", h);
  }, []);

  const pub = useMemo(() => createPublicClient({ chain: { ...chainOf(net), rpcUrls: { default: { http: [rpc] } } }, transport: http(rpc) }), [rpc, net]);
  const ok = isAddress(addr);

  function pickNet(n: Net) {
    setNet(n);
    setAddr(localStorage.getItem(`tw.addr.${n}`) ?? "");
    setRpc(localStorage.getItem(`tw.rpc.${n}`) ?? NETS[n].rpc);
    setGuards([]); setPolicy(null); setLog([]); setMsg("");
  }

  async function loadGuards() {
    if (!ok) return;
    localStorage.setItem("tw.net", net); localStorage.setItem(`tw.addr.${net}`, addr); localStorage.setItem(`tw.rpc.${net}`, rpc);
    try {
      const n = Number(await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "guardCount" }));
      const gs = await Promise.all(Array.from({ length: n }, async (_, i) => {
        const [author, circuitId, kind, fee, active] = await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "guards", args: [BigInt(i)] });
        return { id: i, author, circuitId, kind, fee, active } as Guard;
      }));
      setGuards(gs); setMsg("");
      try {
        const token = await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "feeToken" });
        setDecimals(Number(await pub.readContract({ address: token, abi: erc20Abi, functionName: "decimals" })));
      } catch { setDecimals(6); }
    } catch (e) { setMsg(`load failed: ${(e as Error).message.split("\n")[0]}`); }
  }

  async function loadPolicy() {
    try {
      const [owner, cons, u, balance, spentToday, strikes, guardIds, params] = await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "getPolicy", args: [BigInt(policyId)] });
      setPolicy({ owner, consumer: cons, unit: u, balance, spentToday, strikes, guardIds, params });
      // decisions: scan last 2000 blocks in 100-block windows (X Layer RPC limit)
      const latest = await pub.getBlockNumber({ cacheTime: 0 });
      const rows: any[] = [];
      for (let from = latest > 2000n ? latest - 2000n : 0n; from <= latest; from += 100n) {
        const to = from + 99n < latest ? from + 99n : latest;
        const logs = await pub.getContractEvents({ address: addr as Address, abi: tripwireAbi, eventName: "Checked", args: { policyId: BigInt(policyId) }, fromBlock: from, toBlock: to });
        rows.push(...logs.map((l) => ({ block: l.blockNumber, allowed: l.args.allowed, payee: l.args.payee, amount: l.args.amount, tx: l.transactionHash })));
      }
      setLog(rows.reverse()); setMsg("");
    } catch (e) { setPolicy(null); setMsg(`policy load failed: ${(e as Error).message.split("\n")[0]}`); }
  }

  async function connect() {
    const eth = (window as any).ethereum;
    if (!eth) return setMsg("no injected wallet found");
    const [a] = await eth.request({ method: "eth_requestAccounts" });
    try { await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: NETS[net].hex }] }); } catch {}
    setAcct(a);
    setWalletChain(await eth.request({ method: "eth_chainId" }));
  }

  const wrongChain = acct && walletChain && walletChain.toLowerCase() !== NETS[net].hex;
  const done = async (hash: `0x${string}`, text: string) => { await pub.waitForTransactionReceipt({ hash }); setTx(hash); setMsg(text); };

  const wallet = () => createWalletClient({ account: acct!, chain: chainOf(net), transport: custom((window as any).ethereum) });

  async function createPolicy() {
    if (!acct) return setMsg("connect wallet first");
    const entries = Object.entries(picked);
    if (!entries.length || !isAddress(consumer)) return setMsg("pick guards and set a valid consumer address");
    try {
      const w = wallet();
      const hash = await w.writeContract({ address: addr as Address, abi: tripwireAbi, functionName: "createPolicy", args: [consumer as Address, BigInt(unit), entries.map(([id]) => BigInt(id)), entries.map(([, p]) => Number(p || 0))] });
      const r = await pub.waitForTransactionReceipt({ hash });
      setTx(hash);
      const [ev] = parseEventLogs({ abi: tripwireAbi, logs: r.logs, eventName: "PolicyCreated" });
      setPolicyId(String(ev.args.policyId)); setMsg(`created policy #${ev.args.policyId}`);
    } catch (e) { setMsg(`create failed: ${(e as Error).message.split("\n")[0]}`); }
  }

  async function allow() {
    if (!acct || !isAddress(payee)) return setMsg("connect wallet and enter payee");
    try { const h = await wallet().writeContract({ address: addr as Address, abi: tripwireAbi, functionName: "setAllowed", args: [BigInt(policyId), payee as Address, true] }); await done(h, "payee allowed"); } catch (e) { setMsg(`failed: ${(e as Error).message.split("\n")[0]}`); }
  }

  async function deposit() {
    if (!acct) return setMsg("connect wallet first");
    try {
      const w = wallet();
      const token = await pub.readContract({ address: addr as Address, abi: tripwireAbi, functionName: "feeToken" });
      const amt = parseUnits(dep, decimals);
      let h = await w.writeContract({ address: token, abi: erc20Abi, functionName: "approve", args: [addr as Address, amt] });
      await pub.waitForTransactionReceipt({ hash: h });
      h = await w.writeContract({ address: addr as Address, abi: tripwireAbi, functionName: "deposit", args: [BigInt(policyId), amt] });
      await done(h, "deposited");
    } catch (e) { setMsg(`failed: ${(e as Error).message.split("\n")[0]}`); }
  }

  return (
    <div className="site">
      <SiteNav />
      <main className="shell wide">
        <div className="hero" style={{ paddingTop: 36 }}>
          <span className="label">App</span>
          <h1>Policies &amp; decisions</h1>
          <p className="lede">Load a Tripwire deployment, compose a policy from TapeOut-circuit guards, and watch every allow or block land in the log.</p>
        </div>

        {net === "testnet" && (
          <div className="notice warn-notice" style={{ marginTop: 12 }}>
            <div><b>TESTNET.</b> X Layer testnet has no TapeOut deployment, so testnet demos run on <b>TapeLite</b>, a stand-in processor that runs the same circuits. It is not TapeOut. The official TapeOut processor is on mainnet only.</div>
          </div>
        )}

        <div className="card">
          <div className="card-head"><h2>Deployment</h2></div>
          <div className="row">
            <select style={{ flex: "0 1 190px" }} value={net} onChange={(e) => pickNet(e.target.value as Net)}>
              <option value="testnet">Testnet (1952)</option>
              <option value="mainnet">Mainnet (196)</option>
            </select>
            <input style={{ flex: "2 1 340px" }} className="mono-input" placeholder="Tripwire address 0x…" value={addr} onChange={(e) => setAddr(e.target.value)} />
            <input style={{ flex: "1 1 220px" }} className="mono-input" value={rpc} onChange={(e) => setRpc(e.target.value)} />
            <button className="btn primary" onClick={loadGuards} disabled={!ok}>Load</button>
            <button className="btn ghost" onClick={connect}>{acct ? `${acct.slice(0, 6)}…${acct.slice(-4)}` : "Connect wallet"}</button>
          </div>
          {wrongChain && <div className="notice warn-notice" style={{ marginTop: 12 }}>Your wallet is on chain {parseInt(walletChain!, 16)}, but this page is set to {NETS[net].name} ({NETS[net].id}). Switch networks in your wallet or use Connect wallet again.</div>}
          {msg && <div className={`notice ${/fail/.test(msg) ? "bad-notice" : "ok-notice"}`} style={{ marginTop: 12 }}>{msg}{tx && !/fail/.test(msg) && <> · <a href={`${EXPLORER[net]}/tx/${tx}`} target="_blank" rel="noreferrer">view transaction</a></>}</div>}
        </div>

        <div className="card">
          <div className="card-head"><h2>Guards <span className="count">{guards.length}</span></h2></div>
          <table className="pos">
            <thead><tr><th>#</th><th>Kind</th><th>Circuit</th><th className="amt">Fee / check</th><th>Author</th></tr></thead>
            <tbody>
              {guards.map((g) => (
                <tr key={g.id}><td>{g.id}</td><td>{KINDS[g.kind]}</td><td className="mono">#{String(g.circuitId)}</td><td className="amt mono">{formatUnits(g.fee, decimals)}</td><td className="mono muted">{g.author.slice(0, 10)}…</td></tr>
              ))}
            </tbody>
          </table>
          {!guards.length && <p className="muted small" style={{ marginTop: 10 }}>Load a deployment to see its guards.</p>}
        </div>

        <div className="card">
          <div className="card-head"><h2>Compose a policy</h2></div>
          <div className="row">
            <input style={{ flex: "2 1 340px" }} className="mono-input" placeholder="consumer (agent wallet / GuardedWallet) 0x…" value={consumer} onChange={(e) => setConsumer(e.target.value)} />
            <input style={{ flex: "0 1 140px" }} className="mono-input" value={unit} onChange={(e) => setUnit(e.target.value)} title="amount unit in base units (10000 = 0.01 USDT0)" />
          </div>
          <div className="stack" style={{ marginTop: 12 }}>
            {guards.filter((g) => g.active).map((g) => (
              <div className="row" key={g.id}>
                <label style={{ minWidth: 200, fontWeight: 600 }}>
                  <input type="checkbox" style={{ width: "auto", marginRight: 8 }} checked={g.id in picked} onChange={(e) => setPicked((p) => { const n = { ...p }; if (e.target.checked) n[g.id] = "0"; else delete n[g.id]; return n; })} />
                  #{g.id} {KINDS[g.kind]}
                </label>
                {g.id in picked && g.kind !== 2 && <input style={{ width: 120 }} className="mono-input" value={picked[g.id]} onChange={(e) => setPicked((p) => ({ ...p, [g.id]: e.target.value }))} />}
                {g.id in picked && <span className="muted small">{HELP[KINDS[g.kind]]}</span>}
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 14 }}><button className="btn lime" onClick={createPolicy}>Create policy</button></div>
        </div>

        <div className="card">
          <div className="card-head"><h2>Policy &amp; decision log</h2></div>
          <div className="row">
            <input style={{ width: 90 }} className="mono-input" value={policyId} onChange={(e) => setPolicyId(e.target.value)} />
            <button className="btn primary" onClick={loadPolicy} disabled={!ok}>Load policy</button>
          </div>
          <div className="row">
            <input style={{ flex: "1 1 320px" }} className="mono-input" placeholder="allow payee 0x…" value={payee} onChange={(e) => setPayee(e.target.value)} />
            <button className="btn ghost" onClick={allow}>Allow payee</button>
            <input style={{ width: 90 }} className="mono-input" value={dep} onChange={(e) => setDep(e.target.value)} />
            <button className="btn ghost" onClick={deposit}>Deposit fees</button>
          </div>
          {policy && (
            <div className="stats" style={{ marginTop: 14 }}>
              <div className="stat"><div className="label">Fee balance</div><div className="stat-v">{formatUnits(policy.balance, decimals)}</div></div>
              <div className="stat"><div className="label">Spent today</div><div className="stat-v">{formatUnits(policy.spentToday, decimals)}</div></div>
              <div className="stat"><div className="label">Strikes</div><div className={`stat-v ${policy.strikes ? "warn" : ""}`}>{policy.strikes}</div></div>
              <div className="stat"><div className="label">Guards</div><div className="stat-v">{policy.guardIds.length}</div><div className="muted small mono">{policy.guardIds.map((id: bigint, i: number) => `#${id}(${policy.params[i]})`).join(" ")}</div></div>
            </div>
          )}
          {policy && <p className="mono muted" style={{ marginTop: 10 }}>consumer {policy.consumer}</p>}
          <table className="pos" style={{ marginTop: 12 }}>
            <thead><tr><th>Block</th><th>Verdict</th><th>Payee</th><th className="amt">Amount</th></tr></thead>
            <tbody>
              {log.map((r) => (
                <tr key={r.tx}>
                  <td className="mono">{String(r.block)}</td>
                  <td><span className={`chip ${r.allowed ? "ok-chip" : "bad-chip"}`}>{r.allowed ? "ALLOW" : "BLOCK"}</span></td>
                  <td className="mono muted">{r.payee.slice(0, 12)}…</td>
                  <td className="amt mono">{formatUnits(r.amount, decimals)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
