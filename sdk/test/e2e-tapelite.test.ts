// E2E on a PLAIN local anvil (chain 1952, no fork, no network): deploy TapeLite + circuits + Tripwire via the
// deploy script, seed a GuardedWallet demo, then drive it with the SDK. This is the testnet rehearsal.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, type Address } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { Tripwire, xlayerTestnet } from "../src/index.ts";

const PORT = 8553;
const RPC = `http://127.0.0.1:${PORT}`;
const NAME = "tapelite-e2e";
const chain = { ...xlayerTestnet, rpcUrls: { default: { http: [RPC] } } };
const pub = createPublicClient({ chain, transport: http(RPC) });
const deployerKey = generatePrivateKey();
const deployer = privateKeyToAccount(deployerKey);
const cwd = new URL("..", import.meta.url);
const file = (n: string) => new URL(`../../deployments/${n}`, import.meta.url);

let anvil: ChildProcess;
let dep: any, demo: any;

before(async () => {
  anvil = spawn("anvil", ["--port", String(PORT), "--chain-id", "1952", "--silent"], { stdio: "ignore" });
  for (let i = 0; i < 40; i++) { try { await pub.getBlockNumber(); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  await pub.transport.request({ method: "anvil_setBalance", params: [deployer.address, "0x56BC75E2D63100000"] } as never);
  const env = { ...process.env, RPC_URL: RPC, CHAIN_ID: "1952", PRIVATE_KEY: deployerKey, NAME };
  execFileSync("node", ["scripts/deploy.ts"], { cwd, stdio: "ignore", env: { ...env, DEPLOY_TAPELITE: "1", MOCK_TOKEN: "1", TAPEOUT: "1" } });
  execFileSync("node", ["scripts/seed-demo.ts"], { cwd, stdio: "ignore", env });
  dep = JSON.parse(readFileSync(file(`${NAME}.json`), "utf8"));
  demo = JSON.parse(readFileSync(file(`${NAME}.demo.json`), "utf8"));
});

after(() => {
  anvil?.kill();
  for (const f of [`${NAME}.json`, `${NAME}.demo.json`]) rmSync(file(f), { force: true });
});

test("deployment is labelled testnet + tapelite and has 3 circuits / 5 guards", () => {
  assert.equal(dep.network, "testnet");
  assert.match(dep.processorKind, /tapelite/);
  assert.equal(dep.chainId, 1952);
  assert.deepEqual(Object.values(dep.circuits), ["1", "2", "3"]);
  assert.equal(Object.keys(dep.guards).length, 5);
});

test("seeded GuardedWallet run: right allow/block verdicts and balances", () => {
  assert.deepEqual(demo.results.map((r: any) => r.allowed), [true, false, false, true, true, false]);
  assert.equal(new Set(demo.results.map((r: any) => r.tx)).size, 6);
});

test("SDK reads the seeded policy and the wallet is its consumer", async () => {
  const tw = new Tripwire(dep.tripwire, pub as never);
  const p = await tw.getPolicy(BigInt(demo.policyId));
  assert.equal(p.consumer.toLowerCase(), demo.guardedWallet.toLowerCase());
  assert.equal(p.guardIds.length, 4);
  assert.equal(p.spentToday, 50_000_000n); // 10 + 20 + 20
  assert.ok(p.strikes >= 3n || Number(p.strikes) >= 3);
  const guards = await tw.listGuards();
  assert.equal(guards.length, 5);
});

test("decision log shows 3 allows and 3 blocks", async () => {
  const tw = new Tripwire(dep.tripwire, pub as never);
  const log = await tw.getDecisions(BigInt(demo.policyId), { fromBlock: BigInt(dep.deployBlock) });
  assert.equal(log.filter((l) => l.allowed).length, 3);
  assert.equal(log.filter((l) => !l.allowed).length, 3);
});

test("breaker is open after 3 strikes: even a normal payment through the wallet is refused", async () => {
  const agent = privateKeyToAccount(demo.agentPrivateKey);
  const w = createWalletClient({ account: agent, chain, transport: http(RPC) });
  const gw = parseAbi(["function pay(address,address,uint256) returns (bool)"]);
  const sim = await pub.simulateContract({ address: demo.guardedWallet as Address, abi: gw, functionName: "pay", args: [demo.feeToken, demo.payee, 1_000_000n], account: agent });
  assert.equal(sim.result, false);
  void w;
});

test("only the agent can call pay on the wallet", async () => {
  const gw = parseAbi(["function pay(address,address,uint256) returns (bool)"]);
  await assert.rejects(() =>
    pub.simulateContract({ address: demo.guardedWallet as Address, abi: gw, functionName: "pay", args: [demo.feeToken, demo.payee, 1n], account: deployer }),
  );
});
