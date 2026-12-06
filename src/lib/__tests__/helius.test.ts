import { describe, expect, it } from "vitest";
import { swapsFromHelius, type HeliusTx } from "../helius-parse";

const W = "Wa11et1111111111111111111111111111111111111";
const M = "Mint111111111111111111111111111111111111111";
const tx = (sig: string, ts: number, transfers: HeliusTx["tokenTransfers"], err: unknown = null): HeliusTx => ({
  signature: sig, timestamp: ts, feePayer: W, transactionError: err, tokenTransfers: transfers,
});

describe("swapsFromHelius", () => {
  it("nets transfers of the called mint into buys and sells", () => {
    const s = swapsFromHelius(
      [
        tx("a", 100, [{ fromUserAccount: "pool", toUserAccount: W, tokenAmount: 50, mint: M }, { fromUserAccount: W, toUserAccount: "pool", tokenAmount: 1, mint: "SOL" }]),
        tx("b", 200, [{ fromUserAccount: W, toUserAccount: "pool", tokenAmount: 30, mint: M }]),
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
});
