import {
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
  parseEventLogs,
  erc20Abi,
} from "viem";
import { tripwireAbi } from "./abi.ts";

export { tripwireAbi } from "./abi.ts";
export { xlayer, xlayerTestnet, XLAYER } from "./chain.ts";

export const GuardKind = {
  DailyCap: 0,
  PerPaymentCap: 1,
  PayeeAllowlist: 2,
  Breaker: 3,
  SlippageBand: 4,
} as const;
export type GuardKindName = keyof typeof GuardKind;

export interface Action {
  payee: Address;
  /** token base units (e.g. USDT0 has 6 decimals) */
  amount: bigint;
  /** slippage guard only */
  quotedOut?: bigint;
  minOut?: bigint;
}

export interface GuardDecision {
  guardId: bigint;
  allowed: boolean;
  input: bigint;
  output: bigint;
}

export interface CheckResult {
  allowed: boolean;
  /** per-guard decisions in evaluation order (stops at first deny) */
  decisions: GuardDecision[];
  txHash?: Hex;
}

export interface Policy {
  owner: Address;
  consumer: Address;
  unit: bigint;
  balance: bigint;
  spentToday: bigint;
  strikes: number;
  guardIds: bigint[];
  params: number[];
}

const toAction = (a: Action) =>
  ({ payee: a.payee, amount: a.amount, quotedOut: a.quotedOut ?? 0n, minOut: a.minOut ?? 0n }) as const;

export class Tripwire {
  readonly address: Address;
  readonly publicClient: PublicClient;
  readonly walletClient?: WalletClient;

  constructor(address: Address, publicClient: PublicClient, walletClient?: WalletClient) {
    this.address = address;
    this.publicClient = publicClient;
    this.walletClient = walletClient;
  }

  private get wallet(): WalletClient {
    if (!this.walletClient?.account) throw new Error("walletClient with an account is required for writes");
    return this.walletClient;
  }

  private async write(functionName: string, args: readonly unknown[]): Promise<Hex> {
    const w = this.wallet;
    const { request } = await this.publicClient.simulateContract({
      address: this.address,
      abi: tripwireAbi,
      functionName: functionName as never,
      args: args as never,
      account: w.account!,
    });
    const hash = await w.writeContract(request as never);
    const rcpt = await this.publicClient.waitForTransactionReceipt({ hash });
    if (rcpt.status !== "success") throw new Error(`${functionName} reverted (${hash})`);
    return hash;
  }

  // ───────── reads ─────────

  async feeToken(): Promise<Address> {
    return this.publicClient.readContract({ address: this.address, abi: tripwireAbi, functionName: "feeToken" });
  }

  async getPolicy(policyId: bigint): Promise<Policy> {
    const [owner, consumer, unit, balance, spentToday, strikes, guardIds, params] =
      await this.publicClient.readContract({
        address: this.address,
        abi: tripwireAbi,
        functionName: "getPolicy",
        args: [policyId],
      });
    return { owner, consumer, unit, balance, spentToday, strikes, guardIds: [...guardIds], params: [...params] };
  }

  async getGuard(guardId: bigint) {
    const [author, circuitId, kind, fee, active] = await this.publicClient.readContract({
      address: this.address,
      abi: tripwireAbi,
      functionName: "guards",
      args: [guardId],
    });
    return { author, circuitId, kind, fee, active };
  }

  async listGuards() {
    const n = await this.publicClient.readContract({ address: this.address, abi: tripwireAbi, functionName: "guardCount" });
    return Promise.all(Array.from({ length: Number(n) }, async (_, i) => ({ id: BigInt(i), ...(await this.getGuard(BigInt(i))) })));
  }

  /**
   * Dry-run: would this action pass right now? No state change, no fee charged.
   * Must be called from the policy's consumer/owner account (the contract restricts check()).
   */
  async simulateCheck(policyId: bigint, action: Action): Promise<boolean> {
    const w = this.wallet;
    const { result } = await this.publicClient.simulateContract({
      address: this.address,
      abi: tripwireAbi,
      functionName: "check",
      args: [policyId, toAction(action)],
      account: w.account!,
    });
    return result;
  }

  // ───────── writes ─────────

  registerGuard(circuitId: bigint, kind: GuardKindName, fee: bigint) {
    return this.write("registerGuard", [circuitId, GuardKind[kind], fee]);
  }

  async createPolicy(args: {
    consumer: Address;
    unit: bigint;
    guards: { guardId: bigint; param: number }[];
  }): Promise<{ policyId: bigint; txHash: Hex }> {
    const txHash = await this.write("createPolicy", [
      args.consumer,
      args.unit,
      args.guards.map((g) => g.guardId),
      args.guards.map((g) => g.param),
    ]);
    const rcpt = await this.publicClient.getTransactionReceipt({ hash: txHash });
    const [ev] = parseEventLogs({ abi: tripwireAbi, logs: rcpt.logs, eventName: "PolicyCreated" });
    return { policyId: ev.args.policyId, txHash };
  }

  setAllowed(policyId: bigint, payee: Address, ok = true) {
    return this.write("setAllowed", [policyId, payee, ok]);
  }

  /** Approves the fee token if needed, then deposits prepaid fee balance. */
  async deposit(policyId: bigint, amount: bigint): Promise<Hex> {
    const w = this.wallet;
    const token = await this.feeToken();
    const allowance = await this.publicClient.readContract({
      address: token,
      abi: erc20Abi,
      functionName: "allowance",
      args: [w.account!.address, this.address],
    });
    if (allowance < amount) {
      const h = await w.writeContract({
        address: token,
        abi: erc20Abi,
        functionName: "approve",
        args: [this.address, amount],
        account: w.account!,
        chain: w.chain,
      });
      await this.publicClient.waitForTransactionReceipt({ hash: h });
    }
    return this.write("deposit", [policyId, amount]);
  }

  withdraw() {
    return this.write("withdraw", []);
  }

  /** On-chain check (state-changing, charges fees). Returns the verdict and per-guard decisions. */
  async check(policyId: bigint, action: Action): Promise<CheckResult> {
    const txHash = await this.write("check", [policyId, toAction(action)]);
    const rcpt = await this.publicClient.getTransactionReceipt({ hash: txHash });
    const decisions = parseEventLogs({ abi: tripwireAbi, logs: rcpt.logs, eventName: "Decision" })
      .filter((l) => l.args.policyId === policyId)
      .map((l) => ({
        guardId: l.args.guardId,
        allowed: l.args.allowed,
        input: l.args.input,
        output: l.args.output,
      }));
    const [checked] = parseEventLogs({ abi: tripwireAbi, logs: rcpt.logs, eventName: "Checked" });
    return { allowed: checked.args.allowed, decisions, txHash };
  }

  /**
   * Historical decisions for a policy. X Layer's public RPC caps eth_getLogs at 100 blocks, so this scans
   * in 100-block windows. Pass the deploy/creation block as `fromBlock` for full history
   * (default: the last 2,000 blocks).
   */
  async getDecisions(policyId: bigint, opts: { fromBlock?: bigint; toBlock?: bigint } = {}) {
    const latest = opts.toBlock ?? (await this.publicClient.getBlockNumber({ cacheTime: 0 })) // viem caches blockNumber; bypass;
    const start = opts.fromBlock ?? (latest > 2000n ? latest - 2000n : 0n);
    const out: { allowed: boolean; payee: Address; amount: bigint; block: bigint; txHash: Hex }[] = [];
    for (let from = start; from <= latest; from += 100n) {
      const to = from + 99n < latest ? from + 99n : latest;
      const logs = await this.publicClient.getContractEvents({
        address: this.address,
        abi: tripwireAbi,
        eventName: "Checked",
        args: { policyId },
        fromBlock: from,
        toBlock: to,
      });
      for (const l of logs)
        out.push({ allowed: l.args.allowed!, payee: l.args.payee!, amount: l.args.amount!, block: l.blockNumber, txHash: l.transactionHash });
    }
    return out;
  }
}
