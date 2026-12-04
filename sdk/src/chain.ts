import { defineChain } from "viem";

export const xlayer = defineChain({
  id: 196,
  name: "X Layer",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.xlayer.tech"] } },
  blockExplorers: { default: { name: "OKLink", url: "https://www.oklink.com/xlayer" } },
});

/** Known X Layer (196) addresses — see docs/tapeout-abi.md. */
export const XLAYER = {
  processor: "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355",
  transistors: "0x8e71FC45ff47E5a7bA1ad2960793ebAdD2739D9e",
  usdt0: "0x779Ded0c9e1022225f8E0630b35a9b54bE713736",
} as const;

export const xlayerTestnet = defineChain({
  id: 1952,
  name: "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: ["https://testrpc.xlayer.tech"] } },
  blockExplorers: { default: { name: "OKLink", url: "https://www.oklink.com/xlayer-test" } },
  testnet: true,
});
