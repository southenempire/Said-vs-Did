// Matching engine: given a call (time T, token M) and the influencer's wallets W,
// work out what W did around T and how a follower who bought on the call did.
// Pure and deterministic, so every receipt can be re-computed and hashed.

import type { Candle } from "./coingecko";

export type Swap = {
  signature: string;
  wallet: string;
  side: "buy" | "sell"; // relative to the called token
  tokenAmount: number; // called token units, always positive
  priceUsd: number; // USD per called token at this swap
  ts: number; // unix ms
  source: "coingecko" | "helius";
};

export type Receipt = {
  calledAt: number;
  callPriceUsd: number | null;
  insider: {
    swapsUsed: number;
    boughtBefore: boolean;
    firstBuyAt: number | null;
    hoursBeforeCall: number | null;
    avgEntryUsd: number | null;
    entryVsCallPct: number | null; // negative = bought cheaper than the call price
    positionAtCall: number; // tokens held at T, from observed swaps only
    soldPct: { h1: number; h24: number; d7: number }; // share of position at T sold after T
    firstSellAfterCallMin: number | null;
  };
  follower: {
    entryAt: number | null;
    entryUsd: number | null;
    returnsPct: { h1: number | null; h24: number | null; d7: number | null; now: number | null };
    maxDrawdownPct: number | null;
  };
  verdict: string;
};

const H = 3600_000;
const MIN = 60_000;

export function mergeSwaps(...lists: Swap[][]): Swap[] {
  const bySig = new Map<string, Swap>();
  for (const list of lists) for (const s of list) {
    const key = `${s.signature}:${s.side}`;
    const prev = bySig.get(key);
    if (!prev) bySig.set(key, s);
    // CoinGecko sees one pool's leg of a routed swap; Helius sees the wallet's net
    // change across all legs. Keep CoinGecko's price, take Helius's amount.
    else if (s.source === "helius" && prev.source !== "helius") bySig.set(key, { ...prev, tokenAmount: s.tokenAmount });
  }
  return [...bySig.values()].sort((a, b) => a.ts - b.ts);
}

/** Close of the last candle that opened at or before ts. Candles are [sec, o, h, l, c, v]. */
export function priceAt(candles: Candle[], ts: number): number | null {
  let p: number | null = null;
  for (const c of candles) {
    if (c[0] * 1000 <= ts) p = c[4];
    else break;
  }
  return p;
}

export function buildReceipt(input: {
  calledAt: number;
  wallets: string[];
  swaps: Swap[];
  candles: Candle[]; // minute candles covering at least T-1h .. T+7d (or now)
  nowPriceUsd: number | null;
  now?: number;
}): Receipt {
  const now = input.now ?? Date.now();
  const T = input.calledAt;
  const W = new Set(input.wallets);
  const swaps = input.swaps.filter((s) => W.has(s.wallet)).sort((a, b) => a.ts - b.ts);
  const candles = [...input.candles].sort((a, b) => a[0] - b[0]);

  // --- price at the moment of the call: last close before T
  const callPriceUsd = priceAt(candles, T - 1);

  // --- insider: before T
  const before = swaps.filter((s) => s.ts < T);
  const buysBefore = before.filter((s) => s.side === "buy");
  let position = 0;
  for (const s of before) position += s.side === "buy" ? s.tokenAmount : -s.tokenAmount;
  position = Math.max(0, position);
  const boughtAmt = buysBefore.reduce((a, s) => a + s.tokenAmount, 0);
  const avgEntryUsd = boughtAmt > 0 ? buysBefore.reduce((a, s) => a + s.tokenAmount * s.priceUsd, 0) / boughtAmt : null;
  const firstBuyAt = buysBefore[0]?.ts ?? null;

  // --- insider: after T
  const sellsAfter = swaps.filter((s) => s.ts >= T && s.side === "sell");
  const soldWithin = (ms: number) => {
    if (position <= 0) return 0;
    const amt = sellsAfter.filter((s) => s.ts < T + ms).reduce((a, s) => a + s.tokenAmount, 0);
    return Math.min(100, (amt / position) * 100);
  };
  const firstSell = sellsAfter[0];

  // --- follower: buys at the close of the first full minute candle after T
  const firstAfter = candles.find((c) => c[0] * 1000 >= T);
  const entryAt = firstAfter ? firstAfter[0] * 1000 + MIN : null;
  const entryUsd = firstAfter ? firstAfter[4] : null;
  const ret = (ms: number): number | null => {
    if (entryUsd == null || T + ms > now) return null;
    const p = priceAt(candles, T + ms);
    return p == null ? null : pct(p, entryUsd);
  };
  let maxDrawdownPct: number | null = null;
  if (entryUsd != null && entryAt != null) {
    let peak = entryUsd;
    let dd = 0;
    for (const c of candles) {
      if (c[0] * 1000 < entryAt) continue;
      dd = Math.min(dd, pct(c[3], peak));
      peak = Math.max(peak, c[2]);
    }
    maxDrawdownPct = dd;
  }

  const receipt: Receipt = {
    calledAt: T,
    callPriceUsd,
    insider: {
      swapsUsed: swaps.length,
      boughtBefore: buysBefore.length > 0,
      firstBuyAt,
      hoursBeforeCall: firstBuyAt != null ? (T - firstBuyAt) / H : null,
      avgEntryUsd,
      entryVsCallPct: avgEntryUsd != null && callPriceUsd ? pct(avgEntryUsd, callPriceUsd) : null,
      positionAtCall: position,
      soldPct: { h1: soldWithin(H), h24: soldWithin(24 * H), d7: soldWithin(7 * 24 * H) },
      firstSellAfterCallMin: firstSell ? (firstSell.ts - T) / MIN : null,
    },
    follower: {
      entryAt,
      entryUsd,
      returnsPct: {
        h1: ret(H),
        h24: ret(24 * H),
        d7: ret(7 * 24 * H),
        now: entryUsd != null && input.nowPriceUsd != null ? pct(input.nowPriceUsd, entryUsd) : null,
      },
      maxDrawdownPct,
    },
    verdict: "",
  };
  receipt.verdict = verdictLine(receipt, input.wallets.length === 0);
  return receipt;
}

/** Facts only. Never labels such as scam or rug. */
export function verdictLine(r: Receipt, noWallets = false): string {
  const parts: string[] = [];
  const i = r.insider;
  if (noWallets) parts.push("No wallet on file yet");
  else if (i.swapsUsed === 0) parts.push("No swaps of this token from their listed wallets");
  else if (i.boughtBefore && i.hoursBeforeCall != null) parts.push(`Bought ${fmtDuration(i.hoursBeforeCall)} before calling`);
  else parts.push("No buy before the call");

  if (i.positionAtCall > 0) {
    const windows: [number, string][] = [[i.soldPct.h1, "1h"], [i.soldPct.h24, "24h"], [i.soldPct.d7, "7d"]];
    const w = windows.find(([v]) => v >= 1);
    parts.push(w ? `Sold ${Math.round(w[0])}% within ${w[1]}` : "Held through 7d");
  }
  const f = r.follower.returnsPct;
  if (f.h24 != null) parts.push(`Followers ${signed(f.h24)} at 24h`);
  else if (f.h1 != null) parts.push(`Followers ${signed(f.h1)} at 1h`);
  return parts.join(" · ");
}

export type Scorecard = {
  calls: number;
  medianFollower24hPct: number | null;
  boughtFirstPct: number;
  soldWithin24hPct: number;
};

export function scorecard(receipts: Receipt[]): Scorecard {
  const r24 = receipts.map((r) => r.follower.returnsPct.h24).filter((x): x is number => x != null).sort((a, b) => a - b);
  const median = r24.length ? (r24.length % 2 ? r24[(r24.length - 1) / 2] : (r24[r24.length / 2 - 1] + r24[r24.length / 2]) / 2) : null;
  const n = receipts.length || 1;
  return {
    calls: receipts.length,
    medianFollower24hPct: median,
    boughtFirstPct: (receipts.filter((r) => r.insider.boughtBefore).length / n) * 100,
    soldWithin24hPct: (receipts.filter((r) => r.insider.soldPct.h24 >= 1).length / n) * 100,
  };
}

function pct(a: number, b: number) {
  return ((a - b) / b) * 100;
}
function signed(x: number) {
  const r = Math.round(x);
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r)}%`;
}
function fmtDuration(h: number) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)} days`;
}
