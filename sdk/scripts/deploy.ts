// Deploy Tripwire (+ optionally tape out circuits and register the 5 default guards).
//   RPC_URL=... PRIVATE_KEY=0x... [FEE_TOKEN=0x..|MOCK_TOKEN=1] [TAPEOUT=1 | CIRCUIT_LTE32=id CIRCUIT_LT32=id CIRCUIT_BIT=id] [NAME=xlayer|local] node sdk/scripts/deploy.ts
// Writes deployments/<NAME>.json. Never run against mainnet without reading docs/plan.md (costs ~0.05 OKB + gas).
import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, type Address, type Hex } from "viem";
import { settledHttp } from "./settle.ts";
import { privateKeyToAccount } from "viem/accounts";
import { Tripwire, xlayer, xlayerTestnet, XLAYER } from "../src/index.ts";

const env = (k: string, d?: string) => process.env[k] ?? d;
const RPC = env("RPC_URL", "https://rpc.xlayer.tech")!;
const NAME = env("NAME", "xlayer")!;
const pk = env("PRIVATE_KEY");
if (!pk) throw new Error("PRIVATE_KEY required");

const CHAIN_ID = Number(env("CHAIN_ID", "196"));
const chain = { ...(CHAIN_ID === 1952 ? xlayerTestnet : xlayer), id: CHAIN_ID, rpcUrls: { default: { http: [RPC] } } };
const pub = createPublicClient({ chain, transport: settledHttp(RPC) });
const account = privateKeyToAccount(pk as Hex);
const wallet = createWalletClient({ account, chain, transport: settledHttp(RPC) });
const wait = (hash: Hex) => pub.waitForTransactionReceipt({ hash });

const art = (f: string, n: string) => JSON.parse(readFileSync(new URL(`../../contracts/out/${f}/${n}.json`, import.meta.url), "utf8"));
const netlist = (n: string): Hex => `0x${readFileSync(new URL(`../../circuits/out/${n}.hex`, import.meta.url), "utf8").trim().replace(/^0x/, "")}`;

const procAbi = parseAbi([
  "function tapeout(bytes nl,uint32 nIn,uint32 nOut) payable returns (uint256)",
  "function nextId() view returns (uint256)",
  "function TAPEOUT_FEE() view returns (uint256)",
]);
const trAbi = parseAbi(["function mint(uint256 id,uint256 amount) payable", "function mintPrice() view returns (uint256)", "function protocolFee() view returns (uint256)"]);

let PROCESSOR = (env("PROCESSOR") ?? XLAYER.processor) as Address;
let LITE = false;
if (env("TAPELITE")) {
  PROCESSOR = env("TAPELITE") as Address;
  LITE = true;
  console.log("Reusing TapeLite (stand-in processor, NOT TapeOut):", PROCESSOR);
} else if (env("DEPLOY_TAPELITE") === "1") {
  PROCESSOR = await deploy(art("TapeLite.sol", "TapeLite"));
  LITE = true;
  console.log("TapeLite (stand-in processor, NOT TapeOut):", PROCESSOR);
}
const liteAbi = parseAbi(["function tapeout(bytes nl,uint32 nIn,uint32 nOut) payable returns (uint256)", "function nextId() view returns (uint256)"]);

async function tapeout(name: string, nIn: number, gates: number): Promise<bigint> {
  if (LITE) {
    const id = (await pub.readContract({ address: PROCESSOR, abi: liteAbi, functionName: "nextId" })) + 1n;
    await wait(await wallet.writeContract({ address: PROCESSOR, abi: liteAbi, functionName: "tapeout", args: [netlist(name), nIn, 1] }));
    console.log(`taped out ${name} on TapeLite -> circuit #${id}`);
    return id;
  }
  const [mp, pf, fee] = await Promise.all([
    pub.readContract({ address: XLAYER.transistors, abi: trAbi, functionName: "mintPrice" }),
    pub.readContract({ address: XLAYER.transistors, abi: trAbi, functionName: "protocolFee" }),
    pub.readContract({ address: PROCESSOR, abi: procAbi, functionName: "TAPEOUT_FEE" }),
  ]);
  await wait(await wallet.writeContract({ address: XLAYER.transistors, abi: trAbi, functionName: "mint", args: [0n, BigInt(gates)], value: BigInt(gates) * mp + pf }));
  const id = (await pub.readContract({ address: PROCESSOR, abi: procAbi, functionName: "nextId" })) + 1n; // nextId() = last used id
  await wait(await wallet.writeContract({ address: PROCESSOR, abi: procAbi, functionName: "tapeout", args: [netlist(name), nIn, 1], value: fee }));
  console.log(`taped out ${name} -> circuit #${id}`);
  return id;
}

async function deploy(a: any, args: unknown[] = []): Promise<Address> {
  const r = await wait(await wallet.deployContract({ abi: a.abi, bytecode: a.bytecode.object, args }));
  return r.contractAddress!;
}

const circuits = { LTE32: 0n, LT32: 0n, BIT: 0n };
if (env("TAPEOUT") === "1") {
  circuits.LTE32 = await tapeout("LTE32", 64, 190);
  circuits.LT32 = await tapeout("LT32", 64, 189);
  circuits.BIT = await tapeout("BIT", 8, 2);
} else {
  circuits.LTE32 = BigInt(env("CIRCUIT_LTE32") ?? "0");
  circuits.LT32 = BigInt(env("CIRCUIT_LT32") ?? "0");
  circuits.BIT = BigInt(env("CIRCUIT_BIT") ?? "0");
}

let feeToken = (env("FEE_TOKEN") ?? XLAYER.usdt0) as Address;
if (env("MOCK_TOKEN") === "1") feeToken = await deploy(art("MockToken.sol", "MockToken"));
const protocol = (env("PROTOCOL") ?? account.address) as Address;
const address = await deploy(art("Tripwire.sol", "Tripwire"), [PROCESSOR, feeToken, protocol]);
console.log("Tripwire:", address);

const guards: Record<string, string> = {};
if (circuits.LTE32 && circuits.LT32 && circuits.BIT) {
  const tw = new Tripwire(address, pub, wallet);
  const fee = BigInt(env("GUARD_FEE") ?? "1000"); // 0.001 USDT0 per evaluation (6 decimals)
  const reg = [
    ["PayeeAllowlist", circuits.BIT], ["PerPaymentCap", circuits.LTE32], ["DailyCap", circuits.LTE32],
    ["Breaker", circuits.LT32], ["SlippageBand", circuits.LTE32],
  ] as const;
  for (const [kind, cid] of reg) {
    await tw.registerGuard(cid, kind, fee);
    guards[kind] = String((await tw.listGuards()).at(-1)!.id);
  }
}

const out = {
  chainId: CHAIN_ID, name: NAME, network: CHAIN_ID === 1952 ? "testnet" : "mainnet", processorKind: LITE ? "tapelite (stand-in, NOT TapeOut)" : "tapeout", processor: PROCESSOR, feeToken, tripwire: address, deployer: account.address,
  deployBlock: String(await pub.getBlockNumber({ cacheTime: 0 })),
  circuits: Object.fromEntries(Object.entries(circuits).map(([k, v]) => [k, String(v)])), guards,
};
writeFileSync(new URL(`../../deployments/${NAME}.json`, import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 2));
