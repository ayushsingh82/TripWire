#!/usr/bin/env node
// Tripwire MCP server: lets an AI agent ask "may I do this?" before it spends money.
// Env: TRIPWIRE_ADDRESS (required), RPC_URL (default X Layer), AGENT_PRIVATE_KEY (the policy's consumer key),
//      TOKEN_DECIMALS (default 6 = USDT0), CHAIN_ID (default 196).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createPublicClient, createWalletClient, http, parseEventLogs, parseUnits, formatUnits, isAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { Tripwire, tripwireAbi, xlayer } from "../../sdk/src/index.ts";

const KINDS = ["DailyCap", "PerPaymentCap", "PayeeAllowlist", "Breaker", "SlippageBand"] as const;
const RULES: Record<(typeof KINDS)[number], string> = {
  DailyCap: "total spent today (incl. this payment) must stay within the daily cap",
  PerPaymentCap: "a single payment must not exceed the per-payment cap",
  PayeeAllowlist: "the payee must be on the policy's allowlist",
  Breaker: "too many previously blocked actions (strikes) opens the circuit breaker",
  SlippageBand: "quoted-vs-minimum output must stay within the allowed slippage",
};

const addr = process.env.TRIPWIRE_ADDRESS as Address | undefined;
if (!addr || !isAddress(addr)) {
  console.error("TRIPWIRE_ADDRESS env var (0x…) is required");
  process.exit(1);
}
const rpc = process.env.RPC_URL ?? "https://rpc.xlayer.tech";
const decimals = Number(process.env.TOKEN_DECIMALS ?? 6);
const chain = { ...xlayer, id: Number(process.env.CHAIN_ID ?? 196), rpcUrls: { default: { http: [rpc] } } };
const pub = createPublicClient({ chain, transport: http(rpc) });
const account = process.env.AGENT_PRIVATE_KEY ? privateKeyToAccount(process.env.AGENT_PRIVATE_KEY as Hex) : undefined;
const wallet = account ? createWalletClient({ account, chain, transport: http(rpc) }) : undefined;
const tw = new Tripwire(addr, pub as never, wallet as never);

const text = (obj: unknown, isError = false) => ({
  content: [{ type: "text" as const, text: typeof obj === "string" ? obj : JSON.stringify(obj, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2) }],
  isError,
});

const server = new McpServer({ name: "tripwire", version: "0.1.0" });

server.registerTool(
  "list_guards",
  { description: "List the onchain guards (TapeOut circuits) that policies can use, with kind, per-check fee and author.", inputSchema: {} },
  async () => {
    const gs = await tw.listGuards();
    return text(gs.map((g) => ({ id: g.id, kind: KINDS[g.kind], rule: RULES[KINDS[g.kind]], circuitId: g.circuitId, fee: g.fee, author: g.author, active: g.active })));
  },
);

server.registerTool(
  "get_policy",
  { description: "Read a policy: its guards and limits, today's spend, strikes, and prepaid fee balance.", inputSchema: { policyId: z.string().describe("policy id, e.g. \"0\"") } },
  async ({ policyId }) => {
    const p = await tw.getPolicy(BigInt(policyId));
    const guards = await Promise.all(p.guardIds.map(async (id, i) => {
      const g = await tw.getGuard(id);
      return { guardId: id, kind: KINDS[g.kind], rule: RULES[KINDS[g.kind]], limit: p.params[i] };
    }));
    return text({ ...p, guards, spentTodayHuman: formatUnits(p.spentToday, decimals), note: "limits are in units of `unit` base units (cap = limit × unit)" });
  },
);

server.registerTool(
  "check_action",
  {
    description:
      "Ask Tripwire whether a payment/swap is allowed BEFORE doing it. By default this is a free dry-run (no fees, no state change). " +
      "Set execute=true to record the decision onchain (charges guard fees, counts spend, adds a strike on deny). If allowed=false, DO NOT proceed with the action.",
    inputSchema: {
      policyId: z.string(),
      payee: z.string().describe("recipient address 0x…"),
      amount: z.string().describe("human amount, e.g. \"12.5\" (token decimals applied)"),
      quotedOut: z.string().optional().describe("swap only: expected output in base units"),
      minOut: z.string().optional().describe("swap only: minimum acceptable output in base units"),
      execute: z.boolean().optional().describe("record onchain instead of dry-run (default false)"),
    },
  },
  async ({ policyId, payee, amount, quotedOut, minOut, execute }) => {
    if (!wallet) return text("AGENT_PRIVATE_KEY is not configured: the policy's consumer key is required to call check", true);
    if (!isAddress(payee)) return text("payee is not a valid address", true);
    const action = { payee: payee as Address, amount: parseUnits(amount, decimals), quotedOut: quotedOut ? BigInt(quotedOut) : undefined, minOut: minOut ? BigInt(minOut) : undefined };
    try {
      if (!execute) {
        const allowed = await tw.simulateCheck(BigInt(policyId), action);
        return text({ allowed, mode: "dry-run", advice: allowed ? "Allowed right now. Call again with execute=true to record it, then proceed." : "BLOCKED. Do not proceed. Use explain via get_policy to see which limit applies." });
      }
      const r = await tw.check(BigInt(policyId), action);
      const decisions = await Promise.all(r.decisions.map(async (d) => {
        const g = await tw.getGuard(d.guardId);
        return { guardId: d.guardId, kind: KINDS[g.kind], rule: RULES[KINDS[g.kind]], allowed: d.allowed };
      }));
      return text({ allowed: r.allowed, mode: "executed", txHash: r.txHash, decisions, advice: r.allowed ? "Allowed and recorded. You may proceed." : "BLOCKED. Do not proceed." });
    } catch (e) {
      return text(`check failed: ${(e as Error).message.split("\n")[0]}`, true);
    }
  },
);

server.registerTool(
  "explain_decision",
  { description: "Explain a past recorded check from its transaction hash: which guards ran and which one blocked it.", inputSchema: { txHash: z.string() } },
  async ({ txHash }) => {
    try {
      const rcpt = await pub.getTransactionReceipt({ hash: txHash as Hex });
      const own = rcpt.logs.filter((l) => l.address.toLowerCase() === addr.toLowerCase());
      const decisions = parseEventLogs({ abi: tripwireAbi, logs: own, eventName: "Decision" });
      const [checked] = parseEventLogs({ abi: tripwireAbi, logs: own, eventName: "Checked" });
      if (!checked) return text("no Tripwire check found in that transaction", true);
      const steps = await Promise.all(decisions.map(async (d) => {
        const g = await tw.getGuard(d.args.guardId);
        return `${d.args.allowed ? "PASS" : "BLOCK"}  guard #${d.args.guardId} ${KINDS[g.kind]} — ${RULES[KINDS[g.kind]]}`;
      }));
      return text({ allowed: checked.args.allowed, payee: checked.args.payee, amount: formatUnits(checked.args.amount, decimals), steps });
    } catch (e) {
      return text(`could not explain: ${(e as Error).message.split("\n")[0]}`, true);
    }
  },
);

await server.connect(new StdioServerTransport());
