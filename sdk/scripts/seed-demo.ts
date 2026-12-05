// Seed a deployed Tripwire with a demo: GuardedWallet + policy + funded balances, then run scripted scenarios
// through the wallet as the agent. Needs the same MOCK_TOKEN deployment (mintable fee token).
//   RPC_URL=... CHAIN_ID=1952 PRIVATE_KEY=0x<deployer> NAME=testnet node sdk/scripts/seed-demo.ts
// Writes deployments/<NAME>.demo.json (contains a throwaway TESTNET agent key — gitignored; never use on mainnet).
import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, getContractAddress, http, parseAbi, parseEther, type Address, type Hex } from "viem";
import { settledHttp } from "./settle.ts";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { Tripwire, xlayer, xlayerTestnet } from "../src/index.ts";

const env = (k: string, d?: string) => process.env[k] ?? d;
const RPC = env("RPC_URL", "https://testrpc.xlayer.tech")!;
const NAME = env("NAME", "testnet")!;
const CHAIN_ID = Number(env("CHAIN_ID", "1952"));
const pk = env("PRIVATE_KEY");
if (!pk) throw new Error("PRIVATE_KEY (deployer) required");
if (CHAIN_ID === 196) throw new Error("seed-demo is for testnets/forks only (mock token, throwaway agent key)");

const chain = { ...(CHAIN_ID === 1952 ? xlayerTestnet : xlayer), id: CHAIN_ID, rpcUrls: { default: { http: [RPC] } } };
const pub = createPublicClient({ chain, transport: settledHttp(RPC) });
const deployer = privateKeyToAccount(pk as Hex);
const wallet = createWalletClient({ account: deployer, chain, transport: settledHttp(RPC) });
const wait = (hash: Hex) => pub.waitForTransactionReceipt({ hash });
const dep = JSON.parse(readFileSync(new URL(`../../deployments/${NAME}.json`, import.meta.url), "utf8"));
const art = (f: string, n: string) => JSON.parse(readFileSync(new URL(`../../contracts/out/${f}/${n}.json`, import.meta.url), "utf8"));

const agentKey = (env("AGENT_PRIVATE_KEY") ?? generatePrivateKey()) as Hex;
const agent = privateKeyToAccount(agentKey);
const agentWallet = createWalletClient({ account: agent, chain, transport: settledHttp(RPC) });
const payee = (env("PAYEE") ?? "0x000000000000000000000000000000000000bEEF") as Address;
const stranger: Address = "0x000000000000000000000000000000000000dEaD";

const tokAbi = parseAbi(["function mint(address,uint256)", "function balanceOf(address) view returns (uint256)"]);
const gwAbi = parseAbi(["function pay(address token,address to,uint256 amount) returns (bool)", "event Paid(address indexed token,address indexed to,uint256 amount)", "event Blocked(address indexed token,address indexed to,uint256 amount)"]);

const tw = new Tripwire(dep.tripwire, pub as never, wallet as never);

// agent needs gas
await wait(await wallet.sendTransaction({ to: agent.address, value: parseEther(env("AGENT_GAS", "0.01")!) }));

// policy whose consumer is the (not yet deployed) GuardedWallet
const g = dep.guards;
const nonceAfterPolicy = async () => pub.getTransactionCount({ address: deployer.address, blockTag: "pending" });
const guards = [
  { guardId: BigInt(g.PayeeAllowlist), param: 0 },
  { guardId: BigInt(g.PerPaymentCap), param: 2000 }, // 20.00
  { guardId: BigInt(g.DailyCap), param: 5000 }, // 50.00/day
  { guardId: BigInt(g.Breaker), param: 3 },
];
// createPolicy is one tx; wallet deploy is the next one => wallet nonce = current + 1
const walletAddr = getContractAddress({ from: deployer.address, nonce: BigInt(await nonceAfterPolicy()) + 1n });
const { policyId } = await tw.createPolicy({ consumer: walletAddr, unit: 10_000n, guards });
const gwArt = art("GuardedWallet.sol", "GuardedWallet");
const deployed = (await wait(await wallet.deployContract({ abi: gwArt.abi, bytecode: gwArt.bytecode.object, args: [dep.tripwire, policyId, deployer.address, agent.address] }))).contractAddress!;
if (deployed.toLowerCase() !== walletAddr.toLowerCase()) throw new Error(`wallet address mismatch ${deployed} != ${walletAddr}`);

await tw.setAllowed(policyId, payee);
await wait(await wallet.writeContract({ address: dep.feeToken, abi: tokAbi, functionName: "mint", args: [deployer.address, 10n ** 10n] }));
await tw.deposit(policyId, 10n ** 8n); // fee balance
await wait(await wallet.writeContract({ address: dep.feeToken, abi: tokAbi, functionName: "mint", args: [deployed, 100_000_000n] })); // 100.00 into the wallet

// scripted scenarios, as the agent, through the ENFORCING wallet
const scen: [string, Address, bigint][] = [
  ["pay 10 to approved payee", payee, 10_000_000n],
  ["pay 25 to approved payee (over per-payment cap 20)", payee, 25_000_000n],
  ["pay 5 to unknown address", stranger, 5_000_000n],
  ["pay 20 to approved payee", payee, 20_000_000n],
  ["pay 20 to approved payee (30+20 = 50, at the daily cap)", payee, 20_000_000n],
  ["pay 1 to approved payee (over the 50 daily cap)", payee, 1_000_000n],
];
const results: unknown[] = [];
for (const [label, to, amount] of scen) {
  const sim = await pub.simulateContract({ address: deployed, abi: gwAbi, functionName: "pay", args: [dep.feeToken, to, amount], account: agent });
  const rc = await wait(await agentWallet.writeContract(sim.request as never));
  const out = { label, allowed: sim.result, tx: rc.transactionHash };
  console.log(`${sim.result ? "ALLOW" : "BLOCK"}  ${label}`);
  results.push(out);
}
const [bal, payeeBal] = await Promise.all([
  pub.readContract({ address: dep.feeToken, abi: tokAbi, functionName: "balanceOf", args: [deployed] }),
  pub.readContract({ address: dep.feeToken, abi: tokAbi, functionName: "balanceOf", args: [payee] }),
]);
console.log(`wallet balance ${bal / 10n ** 6n} (started 100) · payee received ${payeeBal / 10n ** 6n}`);

const out = { network: dep.network, tripwire: dep.tripwire, policyId: String(policyId), guardedWallet: deployed, payee, agent: agent.address, agentPrivateKey: agentKey, feeToken: dep.feeToken, results };
writeFileSync(new URL(`../../deployments/${NAME}.demo.json`, import.meta.url), JSON.stringify(out, (_, v) => (typeof v === "bigint" ? String(v) : v), 2) + "\n");
console.log("wrote deployments/" + NAME + ".demo.json");
