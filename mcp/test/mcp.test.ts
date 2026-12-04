// E2E: MCP server over stdio against the local anvil fork deployed by sdk/scripts/deploy.ts (deployments/local.json).
// Sets up its own fork + deployment so it is self-contained.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createPublicClient, createWalletClient, http, parseAbi, type Address } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { Tripwire, xlayer } from "../../sdk/src/index.ts";

const PORT = 8551;
const RPC = `http://127.0.0.1:${PORT}`;
const chain = { ...xlayer, rpcUrls: { default: { http: [RPC] } } };
const pub = createPublicClient({ chain, transport: http(RPC) });
const mkKey = () => generatePrivateKey();
const deployerKey = mkKey(), agentKey = mkKey();
const payee: Address = "0x000000000000000000000000000000000000bEEF";

let anvil: ChildProcess;
let client: Client;
let tripwire: Address;
let policyId: bigint;

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await client.callTool({ name, arguments: args });
  const t = r.content[0].text as string;
  try { return { error: r.isError, json: JSON.parse(t), raw: t }; } catch { return { error: r.isError, json: null, raw: t }; }
};

before(async () => {
  anvil = spawn("anvil", ["--fork-url", "https://rpc.xlayer.tech", "--port", String(PORT), "--chain-id", "196", "--silent"], { stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { await pub.getBlockNumber(); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  const dep = privateKeyToAccount(deployerKey), ag = privateKeyToAccount(agentKey);
  for (const a of [dep.address, ag.address]) await pub.transport.request({ method: "anvil_setBalance", params: [a, "0x56BC75E2D63100000"] } as never);

  execFileSync("node", ["../sdk/scripts/deploy.ts"], {
    cwd: new URL("..", import.meta.url), stdio: "ignore",
    env: { ...process.env, RPC_URL: RPC, PRIVATE_KEY: deployerKey, TAPEOUT: "1", MOCK_TOKEN: "1", NAME: "mcp-test" },
  });
  const d = JSON.parse(readFileSync(new URL("../../deployments/mcp-test.json", import.meta.url), "utf8"));
  tripwire = d.tripwire;

  const wallet = createWalletClient({ account: dep, chain, transport: http(RPC) });
  const tw = new Tripwire(tripwire, pub as never, wallet as never);
  ({ policyId } = await tw.createPolicy({
    consumer: ag.address, unit: 10_000n,
    guards: [{ guardId: BigInt(d.guards.PayeeAllowlist), param: 0 }, { guardId: BigInt(d.guards.PerPaymentCap), param: 2000 }, { guardId: BigInt(d.guards.DailyCap), param: 5000 }, { guardId: BigInt(d.guards.Breaker), param: 3 }],
  }));
  await tw.setAllowed(policyId, payee);
  const tokAbi = parseAbi(["function mint(address,uint256)"]);
  await pub.waitForTransactionReceipt({ hash: await wallet.writeContract({ address: d.feeToken, abi: tokAbi, functionName: "mint", args: [dep.address, 10n ** 9n] }) });
  await tw.deposit(policyId, 10n ** 8n);

  client = new Client({ name: "test", version: "0" });
  await client.connect(new StdioClientTransport({
    command: "node", args: ["src/server.ts"], cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env as Record<string, string>, TRIPWIRE_ADDRESS: tripwire, RPC_URL: RPC, AGENT_PRIVATE_KEY: agentKey },
  }));
});

after(async () => { await client?.close(); anvil?.kill(); });

test("lists the four tools", async () => {
  const t = await client.listTools();
  assert.deepEqual(t.tools.map((x) => x.name).sort(), ["check_action", "explain_decision", "get_policy", "list_guards"]);
});

test("list_guards returns the 5 default guards", async () => {
  const r = await call("list_guards");
  assert.equal(r.json.length, 5);
  assert.deepEqual(r.json.map((g: any) => g.kind), ["PayeeAllowlist", "PerPaymentCap", "DailyCap", "Breaker", "SlippageBand"]);
});

test("get_policy shows guards and limits", async () => {
  const r = await call("get_policy", { policyId: String(policyId) });
  assert.equal(r.json.guards.length, 4);
  assert.equal(r.json.guards[1].limit, 2000);
});

test("check_action dry-run allows normal, blocks big and unknown payee", async () => {
  assert.equal((await call("check_action", { policyId: String(policyId), payee, amount: "10" })).json.allowed, true);
  assert.equal((await call("check_action", { policyId: String(policyId), payee, amount: "25" })).json.allowed, false);
  assert.equal((await call("check_action", { policyId: String(policyId), payee: "0x000000000000000000000000000000000000dEaD", amount: "1" })).json.allowed, false);
});

test("check_action execute records onchain and explain_decision explains the block", async () => {
  const ok = await call("check_action", { policyId: String(policyId), payee, amount: "10", execute: true });
  assert.equal(ok.json.allowed, true);
  const bad = await call("check_action", { policyId: String(policyId), payee, amount: "30", execute: true });
  assert.equal(bad.json.allowed, false);
  assert.equal(bad.json.decisions.at(-1).kind, "PerPaymentCap");
  const ex = await call("explain_decision", { txHash: bad.json.txHash });
  assert.equal(ex.json.allowed, false);
  assert.ok(ex.json.steps.some((s: string) => s.startsWith("BLOCK") && s.includes("PerPaymentCap")));
  const p = await call("get_policy", { policyId: String(policyId) });
  assert.equal(p.json.spentTodayHuman, "10");
});

test("invalid input is an error, not a crash", async () => {
  const r = await call("check_action", { policyId: String(policyId), payee: "nope", amount: "1" });
  assert.equal(r.error, true);
});
