import { describe, expect, it } from "vitest";
import { buysFromHelius, dropFrequentReceivers, swapsFromHelius, type HeliusTx } from "../helius-parse";

const W = "Wa11et1111111111111111111111111111111111111";
const M = "Mint111111111111111111111111111111111111111";
const tx = (sig: string, ts: number, transfers: HeliusTx["tokenTransfers"], err: unknown = null, native: HeliusTx["nativeTransfers"] = []): HeliusTx => ({
  signature: sig, timestamp: ts, feePayer: W, transactionError: err, tokenTransfers: transfers, nativeTransfers: native,
});

describe("swapsFromHelius", () => {
  it("nets transfers of the called mint into buys and sells", () => {
    const s = swapsFromHelius(
      [
        tx("a", 100, [{ fromUserAccount: "pool", toUserAccount: W, tokenAmount: 50, mint: M }, { fromUserAccount: W, toUserAccount: "pool", tokenAmount: 1, mint: "SOL" }]),
        tx("b", 200, [{ fromUserAccount: W, toUserAccount: "pool", tokenAmount: 30, mint: M }], null, [{ fromUserAccount: "pool", toUserAccount: W, amount: 5_000_000 }]),
        tx("c", 300, [{ fromUserAccount: W, toUserAccount: "pool", tokenAmount: 5, mint: "OTHER" }]),
        tx("d", 400, [{ fromUserAccount: "pool", toUserAccount: W, tokenAmount: 9, mint: M }], "failed"),
      ],
      W,
      M,
    );
    expect(s.map((x) => [x.signature, x.side, x.tokenAmount, x.ts])).toEqual([
      ["a", "buy", 50, 100_000],
      ["b", "sell", 30, 200_000],
    ]);
  });

  it("skips plain transfers with nothing going the other way", () => {
    const s = swapsFromHelius(
      [
        tx("in", 100, [{ fromUserAccount: "friend", toUserAccount: W, tokenAmount: 10, mint: M }]),
        tx("out", 200, [{ fromUserAccount: W, toUserAccount: "friend", tokenAmount: 10, mint: M }]),
      ],
      W,
      M,
    );
    expect(s).toEqual([]);
  });

  it("counts a buy paid in native SOL that Helius labels TRANSFER", () => {
    // Shape of a real BONK buy seen 6 Dec 2026: wSOL moves between pool accounts, the
    // wallet pays in native SOL and receives the token.
    const s = swapsFromHelius(
      [
        tx(
          "bonk",
          500,
          [
            { fromUserAccount: "poolA", toUserAccount: "poolB", tokenAmount: 0.0004, mint: "So11111111111111111111111111111111111111112" },
            { fromUserAccount: "pool", toUserAccount: W, tokenAmount: 14540.41, mint: M },
          ],
          null,
          [{ fromUserAccount: W, toUserAccount: "router", amount: 8_021_920 }],
        ),
      ],
      W,
      M,
    );
    expect(s.map((x) => [x.signature, x.side, x.tokenAmount])).toEqual([["bonk", "buy", 14540.41]]);
  });
});

describe("buysFromHelius", () => {
  it("returns buys by each transaction's fee payer and ignores sells", () => {
    const B = "Buyer11111111111111111111111111111111111111";
    const S = "Seller1111111111111111111111111111111111111";
    const txs: HeliusTx[] = [
      { signature: "x", timestamp: 100, feePayer: B, transactionError: null, tokenTransfers: [{ fromUserAccount: "pool", toUserAccount: B, tokenAmount: 10, mint: M }, { fromUserAccount: B, toUserAccount: "pool", tokenAmount: 1, mint: "SOL" }] },
      { signature: "y", timestamp: 110, feePayer: S, transactionError: null, tokenTransfers: [{ fromUserAccount: S, toUserAccount: "pool", tokenAmount: 4, mint: M }], nativeTransfers: [{ fromUserAccount: "pool", toUserAccount: S, amount: 1 }] },
    ];
    expect(buysFromHelius(txs, M)).toEqual([{ wallet: B, tx: "x", ts: 100_000, tokenAmount: 10 }]);
  });
});

describe("dropFrequentReceivers", () => {
  it("drops an account that receives in most transactions (a pool), keeps traders", () => {
    const buys = Array.from({ length: 12 }, (_, i) => [
      { wallet: "pool", tx: `t${i}` },
      { wallet: `trader${i}`, tx: `t${i}` },
    ]).flat();
    const kept = dropFrequentReceivers(buys);
    expect(kept.some((b) => b.wallet === "pool")).toBe(false);
    expect(kept).toHaveLength(12);
  });
});
