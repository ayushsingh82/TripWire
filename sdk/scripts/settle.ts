// HTTP transport for load-balanced RPCs (X Layer testnet). A read sent right after a mined tx can land on a node that has not
// seen that block yet. After every receipt, wait until the RPC reports the receipt's block on several consecutive calls.
import { custom, http, type Transport } from "viem";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function settledHttp(url: string, { confirmations = 3, timeoutMs = 20_000 } = {}): Transport {
  const base = http(url)({ retryCount: 3 } as never);
  return custom({
    async request({ method, params }: { method: string; params?: unknown }) {
      const result = await base.request({ method, params } as never);
      if (method === "eth_getTransactionReceipt" && result && (result as { blockNumber?: string }).blockNumber) {
        const target = BigInt((result as { blockNumber: string }).blockNumber);
        const until = Date.now() + timeoutMs;
        let streak = 0;
        while (streak < confirmations && Date.now() < until) {
          const bn = BigInt((await base.request({ method: "eth_blockNumber" } as never)) as string);
          streak = bn >= target ? streak + 1 : 0;
          if (streak < confirmations) await sleep(400);
        }
        await sleep(800);
      }
      return result;
    },
  });
}
