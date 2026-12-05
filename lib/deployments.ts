// Public addresses of the live deployments, used as defaults by /app. No keys here.
export const DEPLOYMENTS = {
  testnet: {
    tripwire: "0x98875697479d9d25913d17d309606d433b3905fd",
    processor: "0x426fef183ca7f864a02de55b97ab5e4890bfcd22", // TapeLite stand-in (TapeOut has no testnet deployment)
    feeToken: "0x5d472b96b8177470e228dcf16d9b6492ff6dea94", // mock USDT0
    deployBlock: 48001598n,
    demo: {
      policyId: "0",
      guardedWallet: "0x8b5ac02a95f6f1fd6fd7d2401246030f58eee942",
      agent: "0xa5E7fD226B8ea166E96d60231bCC5901aA27bD3D",
      payee: "0x000000000000000000000000000000000000bEEF",
      // Seeded decisions (scripts/seed-demo.ts). The RPC only allows 100-block log queries, so the app reads these receipts directly.
      txs: [
        "0x4b2953459c5be5b4da1005ab77232b2b1cbb02bccc04aefb6531677396669c51",
        "0xac4a7e30ec6347e866cb67f711ca80c3fc943f11d85f09ad787f17b11cda7ad5",
        "0x6c2ec6d60aeb6c54129204df2d125f68506a0bd2ef8ae0c32065ef373535589d",
        "0x27622b021b1e0fc5db68ba4f117ae7b56c6e2bbfa68e9c201d79bb0f8614c89e",
        "0xd0500881ac7f52aeff36b052c722dc520be66046ad407487ae00b920622f511f",
        "0x1253f89ab78baf6624102afec8bd9f75c8d3905c3d78f97df83f9e658fb83e84",
      ] as `0x${string}`[],
    },
  },
  mainnet: null,
} as const;
