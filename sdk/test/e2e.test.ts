// E2E: SDK against a local anvil fork of X Layer with the REAL TapeOut processor.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { Tripwire, xlayer, XLAYER } from "../src/index.ts";

const PORT = 8549;
const RPC = `http://127.0.0.1:${PORT}`;
const art = (f: string, n: string) => JSON.parse(readFileSync(new URL(`../../contracts/out/${f}/${n}.json`, import.meta.url), "utf8"));
const netlist = (n: string): Hex => `0x${readFileSync(new URL(`../../circuits/out/${n}.hex`, import.meta.url), "utf8").trim().replace(/^0x/, "")}`;

let anvil: ChildProcess;
const chain = { ...xlayer, rpcUrls: { default: { http: [RPC] } } };
const pub = createPublicClient({ chain, transport: http(RPC) });
const mk = () => {
  const account = privateKeyToAccount(generatePrivateKey());
  return { account, wallet: createWalletClient({ account, chain, transport: http(RPC) }) };
};
const author = mk(), owner = mk(), agent = mk();
const payee: Address = "0x000000000000000000000000000000000000bEEF";
const stranger: Address = "0x000000000000000000000000000000000000dEaD";

const procAbi = parseAbi([
  "function tapeout(bytes nl,uint32 nIn,uint32 nOut) payable returns (uint256)",
  "function nextId() view returns (uint256)",
  "function TAPEOUT_FEE() view returns (uint256)",
]);
const trAbi = parseAbi(["function mint(uint256 id,uint256 amount) payable", "function mintPrice() view returns (uint256)", "function protocolFee() view returns (uint256)"]);
const tokAbi = parseAbi(["function mint(address,uint256)"]);

let tw: Tripwire;
let policyId: bigint;
let startBlock: bigint;

async function tapeout(name: string, nIn: number, gates: number): Promise<bigint> {
  const [mp, pf, fee] = await Promise.all([
    pub.readContract({ address: XLAYER.transistors, abi: trAbi, functionName: "mintPrice" }),
    pub.readContract({ address: XLAYER.transistors, abi: trAbi, functionName: "protocolFee" }),
    pub.readContract({ address: XLAYER.processor, abi: procAbi, functionName: "TAPEOUT_FEE" }),
  ]);
  const wait = (hash: Hex) => pub.waitForTransactionReceipt({ hash });
  await wait(await author.wallet.writeContract({ address: XLAYER.transistors, abi: trAbi, functionName: "mint", args: [0n, BigInt(gates)], value: BigInt(gates) * mp + pf }));
  const id = (await pub.readContract({ address: XLAYER.processor, abi: procAbi, functionName: "nextId" })) + 1n;
  await wait(await author.wallet.writeContract({ address: XLAYER.processor, abi: procAbi, functionName: "tapeout", args: [netlist(name), nIn, 1], value: fee }));
  return id;
}

async function deploy(a: any, args: unknown[] = []): Promise<Address> {
  const hash = await owner.wallet.deployContract({ abi: a.abi, bytecode: a.bytecode.object, args });
  return (await pub.waitForTransactionReceipt({ hash })).contractAddress!;
}

before(async () => {
  anvil = spawn("anvil", ["--fork-url", "https://rpc.xlayer.tech", "--port", String(PORT), "--chain-id", "196", "--silent"], { stdio: "ignore" });
  for (let i = 0; i < 60; i++) {
    try { await pub.getBlockNumber(); break; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  for (const u of [author, owner, agent])
    await pub.transport.request({ method: "anvil_setBalance", params: [u.account.address, "0x56BC75E2D63100000"] } as never);

  startBlock = await pub.getBlockNumber();
  const lte = await tapeout("LTE32", 64, 190);
  const lt = await tapeout("LT32", 64, 189);
  const bit = await tapeout("BIT", 8, 2);

  const token = await deploy(art("MockToken.sol", "MockToken"));
  const twAddr = await deploy(art("Tripwire.sol", "Tripwire"), [XLAYER.processor, token, owner.account.address]);
  await pub.waitForTransactionReceipt({ hash: await owner.wallet.writeContract({ address: token, abi: tokAbi, functionName: "mint", args: [owner.account.address, 10n ** 9n] }) });

  const asAuthor = new Tripwire(twAddr, pub, author.wallet);
  const gPayee = await asAuthor.registerGuard(bit, "PayeeAllowlist", 100n);
  await asAuthor.registerGuard(lte, "PerPaymentCap", 100n);
  await asAuthor.registerGuard(lte, "DailyCap", 100n);
  await asAuthor.registerGuard(lt, "Breaker", 100n);
  void gPayee;

  tw = new Tripwire(twAddr, pub, owner.wallet);
  const guards = await tw.listGuards();
  const byKind = (k: number) => guards.find((g) => g.kind === k)!.id;
  ({ policyId } = await tw.createPolicy({
    consumer: agent.account.address,
    unit: 10_000n,
    guards: [
      { guardId: byKind(2), param: 0 },
      { guardId: byKind(1), param: 2000 },
      { guardId: byKind(0), param: 5000 },
      { guardId: byKind(3), param: 3 },
    ],
  }));
  await tw.setAllowed(policyId, payee);
  await tw.deposit(policyId, 10n ** 8n);
});

after(() => anvil?.kill());

test("allows a normal payment and returns per-guard decisions", async () => {
  const asAgent = new Tripwire(tw.address, pub, agent.wallet);
  const r = await asAgent.check(policyId, { payee, amount: 10_000_000n });
  assert.equal(r.allowed, true);
  assert.equal(r.decisions.length, 4);
  assert.ok(r.decisions.every((d) => d.allowed));
});

test("simulateCheck is a free dry-run and does not change state", async () => {
  const asAgent = new Tripwire(tw.address, pub, agent.wallet);
  const before = await tw.getPolicy(policyId);
  assert.equal(await asAgent.simulateCheck(policyId, { payee, amount: 5_000_000n }), true);
  assert.equal(await asAgent.simulateCheck(policyId, { payee: stranger, amount: 1n }), false);
  const after = await tw.getPolicy(policyId);
  assert.equal(after.spentToday, before.spentToday);
  assert.equal(after.balance, before.balance);
});

test("denies over per-payment cap and stranger payee; reports which guard said no", async () => {
  const asAgent = new Tripwire(tw.address, pub, agent.wallet);
  const over = await asAgent.check(policyId, { payee, amount: 25_000_000n });
  assert.equal(over.allowed, false);
  assert.equal(over.decisions.at(-1)!.allowed, false);
  const unknown = await asAgent.check(policyId, { payee: stranger, amount: 1_000_000n });
  assert.equal(unknown.allowed, false);
  assert.equal(unknown.decisions.length, 1); // first guard (allowlist) short-circuits
});

test("decision history, policy state and author earnings", async () => {
  const hist = await tw.getDecisions(policyId, { fromBlock: startBlock });
  assert.equal(hist.length, 3);
  assert.deepEqual(hist.map((h) => h.allowed), [true, false, false]);
  const p = await tw.getPolicy(policyId);
  assert.equal(p.strikes, 2);
  assert.equal(p.spentToday, 10_000_000n);
  assert.ok(p.balance < 10n ** 8n);
});

test("non-consumer cannot call check", async () => {
  const stranger2 = new Tripwire(tw.address, pub, author.wallet);
  await assert.rejects(() => stranger2.check(policyId, { payee, amount: 1n }));
});
