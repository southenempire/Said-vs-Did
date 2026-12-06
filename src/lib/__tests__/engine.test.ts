import { describe, expect, it } from "vitest";
import { buildReceipt, mergeSwaps, scorecard, type Swap } from "../engine";
import type { Candle } from "../coingecko";

const T = Date.parse("2026-12-01T12:00:00Z");
const MIN = 60_000, H = 3600_000;
const W = "Wa11et1111111111111111111111111111111111111";

// Price 1.0 until T, pumps to 2.0 for an hour, then decays to 0.3 over 7 days.
function candles(): Candle[] {
  const out: Candle[] = [];
  for (let t = T - 2 * H; t < T + 8 * 24 * H; t += MIN) {
    let p = 1;
    if (t >= T && t < T + H) p = 2;
    else if (t >= T + H) p = Math.max(0.3, 2 - ((t - T - H) / (24 * H)) * 1.5);
    out.push([t / 1000, p, p * 1.01, p * 0.99, p, 1000]);
  }
  return out;
}

const s = (o: Partial<Swap>): Swap => ({ signature: Math.random().toString(36), wallet: W, side: "buy", tokenAmount: 0, priceUsd: 1, ts: T, source: "coingecko", ...o });

describe("buildReceipt", () => {
  const swaps = [
    s({ signature: "a", side: "buy", tokenAmount: 1000, priceUsd: 0.5, ts: T - 3 * H }),
    s({ signature: "b", side: "buy", tokenAmount: 1000, priceUsd: 1.0, ts: T - 1 * H }),
    s({ signature: "c", side: "sell", tokenAmount: 1240, priceUsd: 2.0, ts: T + 20 * MIN }),
    s({ signature: "d", side: "sell", tokenAmount: 760, priceUsd: 1.5, ts: T + 10 * H }),
    s({ signature: "z", wallet: "someoneElse", side: "buy", tokenAmount: 9e9, ts: T - H }),
  ];
  const r = buildReceipt({ calledAt: T, wallets: [W], swaps, candles: candles(), nowPriceUsd: 0.3, now: T + 30 * 24 * H });

  it("computes entry before the call", () => {
    expect(r.insider.boughtBefore).toBe(true);
    expect(r.insider.hoursBeforeCall).toBe(3);
    expect(r.insider.avgEntryUsd).toBeCloseTo(0.75);
    expect(r.callPriceUsd).toBe(1);
    expect(r.insider.entryVsCallPct).toBeCloseTo(-25);
    expect(r.insider.positionAtCall).toBe(2000);
  });
  it("computes sells after the call as a share of the position", () => {
    expect(r.insider.soldPct.h1).toBeCloseTo(62);
    expect(r.insider.soldPct.h24).toBe(100);
    expect(r.insider.firstSellAfterCallMin).toBe(20);
  });
  it("computes follower returns from the first candle after T", () => {
    expect(r.follower.entryUsd).toBe(2);
    expect(r.follower.returnsPct.h1).toBeCloseTo(0); // candle opening at T+1h starts the decay at 2.0
    expect(r.follower.returnsPct.h24).toBeCloseTo(-71.875);
    expect(r.follower.returnsPct.now).toBeCloseTo(-85);
    expect(r.follower.maxDrawdownPct!).toBeLessThan(-80);
  });
  it("writes a factual verdict", () => {
    expect(r.verdict).toBe("Bought 3h before calling · Sold 62% within 1h · Followers −72% at 24h");
    expect(r.verdict).not.toMatch(/scam|rug/i);
  });
  it("leaves future windows empty", () => {
    const early = buildReceipt({ calledAt: T, wallets: [W], swaps, candles: candles(), nowPriceUsd: 2, now: T + 2 * H });
    expect(early.follower.returnsPct.h24).toBeNull();
    expect(early.follower.returnsPct.h1).not.toBeNull();
  });
  it("says so when the wallets never touched the token", () => {
    const none = buildReceipt({ calledAt: T, wallets: [W], swaps: [], candles: candles(), nowPriceUsd: 0.3, now: T + 30 * 24 * H });
    expect(none.verdict.startsWith("No swaps of this token from their listed wallets")).toBe(true);
  });
});

describe("mergeSwaps and scorecard", () => {
  it("de-duplicates by signature", () => {
    const a = s({ signature: "x", source: "coingecko" });
    const b = s({ signature: "x", source: "helius" });
    expect(mergeSwaps([a], [b])).toEqual([a]);
  });
  it("takes the wallet's full amount from Helius when a route splits across pools", () => {
    const cg = s({ signature: "x", source: "coingecko", tokenAmount: 254162.8, priceUsd: 1.79e-6 });
    const he = s({ signature: "x", source: "helius", tokenAmount: 268703.2, priceUsd: 0 });
    expect(mergeSwaps([cg], [he])).toEqual([{ ...cg, tokenAmount: 268703.2 }]);
  });
  it("aggregates receipts", () => {
    const base = buildReceipt({ calledAt: T, wallets: [W], swaps: [], candles: candles(), nowPriceUsd: 1, now: T + 30 * 24 * H });
    const sc = scorecard([base, base]);
    expect(sc.calls).toBe(2);
    expect(sc.boughtFirstPct).toBe(0);
    expect(sc.medianFollower24hPct).toBeCloseTo(-71.875);
  });
});
