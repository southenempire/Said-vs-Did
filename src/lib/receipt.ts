import "server-only";
import { getOhlcv, getPoolTradesDeep, getTokenPrices, getTokenWithPools, type Candle } from "./coingecko";
import { getMintBuys, getWalletSwaps } from "./helius";
import { buildReceipt, mergeSwaps, priceAt, type Receipt, type Swap } from "./engine";

const H = 3600_000;
const D = 24 * H;
const LOOKBACK = 30 * D; // how far before the call we look for the insider's entry
export const MAX_WALLETS = 10; // caps Helius fan-out per receipt

export type ReceiptBundle = {
  /** Buys by other wallets in the 30 min before the call. Not part of the stored, hashed body. */
  preCallBuys?: { wallet: string; tx: string; ts: number; tokenAmount: number; volumeUsd: number }[];
  token: { address: string; symbol: string; name: string; image: string | null };
  pool: { address: string; name: string; dex: string | null } | null;
  wallets: string[];
  calledAt: number;
  receipt: Receipt;
  swaps: Swap[]; // the insider swaps the receipt used, each with tx signature for audit
  chart: [number, number][]; // [unix ms, close] for the receipt chart
  coverage: { heliusComplete: boolean; candleSource: "minute+hour" };
  attribution: "Data by CoinGecko";
};

/**
 * Candles for a receipt: hourly from T-30d to T+7d (one call), with minute candles
 * laid over T-2h .. T+24h where timing matters. Hour candles inside the minute window
 * are dropped so priceAt never reads an hourly close for a moment inside that hour.
 */
export async function receiptCandles(pool: string, mint: string, T: number, now = Date.now()): Promise<Candle[]> {
  const end = Math.min(now, T + 7 * D + H);
  const hours = await getOhlcv(pool, { timeframe: "hour", beforeTs: Math.floor(end / 1000), limit: 1000, token: mint });

  const mEnd = Math.min(now, T + D);
  const mStart = T - 2 * H;
  const minutes: Candle[] = [];
  let before = Math.floor(mEnd / 1000);
  for (let i = 0; i < 3 && before * 1000 > mStart; i++) {
    const batch = await getOhlcv(pool, { timeframe: "minute", beforeTs: before, limit: 1000, token: mint });
    if (!batch.length) break;
    minutes.push(...batch.filter((c) => c[0] * 1000 >= mStart));
    before = batch[0][0];
  }
  const firstMin = minutes.length ? Math.min(...minutes.map((c) => c[0])) : Infinity;
  const lastMin = minutes.length ? Math.max(...minutes.map((c) => c[0])) : -Infinity;
  const merged = new Map<number, Candle>();
  for (const c of hours) if (c[0] + 3600 <= firstMin || c[0] > lastMin) merged.set(c[0], c);
  for (const c of minutes) merged.set(c[0], c);
  return [...merged.values()].sort((a, b) => a[0] - b[0]);
}

export async function computeReceipt(input: { mint: string; calledAt: number; wallets: string[] }): Promise<ReceiptBundle> {
  const now = Date.now();
  const { mint, calledAt: T } = input;
  if (T > now) throw new ReceiptError(400, "The call time is in the future. Pick the time the post went out.");
  const wallets = [...new Set(input.wallets)].slice(0, MAX_WALLETS);

  const { token, pools } = await getTokenWithPools(mint);
  // Deepest pool that already existed at the call: a pool created later has no
  // price history around the call.
  const pool = pools.find((p) => p.createdAt == null || p.createdAt <= T) ?? null;
  if (!pool) throw new ReceiptError(404, "CoinGecko lists no pool for this token that existed at the call time");

  const [candles, prices, cgTrades, helius] = await Promise.all([
    receiptCandles(pool.address, mint, T, now),
    getTokenPrices([mint]).catch(() => ({}) as Record<string, number>),
    getPoolTradesDeep(pool.address, mint).catch(() => []),
    Promise.all(wallets.map((w) => walletSwapsAroundCall(w, mint, T, now))),
  ]);

  const W = new Set(wallets);
  const cgSwaps: Swap[] = cgTrades
    .filter((t) => W.has(t.from))
    .map((t) => ({ signature: t.txHash, wallet: t.from, side: t.kind, tokenAmount: t.tokenAmount, priceUsd: t.priceUsd, ts: t.ts, source: "coingecko" }));
  const swaps = mergeSwaps(cgSwaps, ...helius.map((h) => h.swaps)).map((s) =>
    s.priceUsd > 0 ? s : { ...s, priceUsd: priceAt(candles, s.ts) ?? 0 },
  );

  const receipt = buildReceipt({ calledAt: T, wallets, swaps, candles, nowPriceUsd: prices[mint] ?? null, now });

  return {
    token: { address: token.address, symbol: token.symbol, name: token.name, image: token.image_url ?? null },
    pool: { address: pool.address, name: pool.name, dex: pool.dex },
    wallets,
    calledAt: T,
    receipt,
    swaps,
    chart: candles.filter((c) => c[0] * 1000 >= T - 6 * H).map((c) => [c[0] * 1000, c[4]]),
    coverage: { heliusComplete: helius.every((h) => h.complete), candleSource: "minute+hour" },
    attribution: "Data by CoinGecko",
    preCallBuys: await preCallBuys(mint, T, cgTrades, W, candles),
  };
}

export class ReceiptError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Busy wallets trade thousands of times a week. Read the part that decides the
// verdict first (entry before the call, exits in the first day), then the rest of
// the week, so a page limit cuts the least important part.
async function walletSwapsAroundCall(wallet: string, mint: string, T: number, now: number) {
  const nearEnd = Math.min(now, T + D);
  const near = await getWalletSwaps(wallet, mint, T - LOOKBACK, nearEnd, 30);
  if (nearEnd >= now) return near;
  const later = await getWalletSwaps(wallet, mint, nearEnd + 1, Math.min(now, T + 7 * D), 10).catch(() => null);
  if (!later) return { swaps: near.swaps, complete: false };
  return { swaps: [...near.swaps, ...later.swaps], complete: near.complete && later.complete };
}

const PRE_WINDOW = 30 * 60_000;

type CgTrade = Awaited<ReturnType<typeof getPoolTradesDeep>>[number];

// Buys by other wallets in the 30 minutes before the post. CoinGecko's pool trades
// only reach back about a day, so for older calls the mint's own history is read.
async function preCallBuys(mint: string, T: number, cgTrades: CgTrade[], W: Set<string>, candles: Candle[]) {
  const oldest = cgTrades.length ? Math.min(...cgTrades.map((t) => t.ts)) : Infinity;
  if (oldest <= T - PRE_WINDOW) {
    return cgTrades
      .filter((t) => t.kind === "buy" && !W.has(t.from) && t.ts < T && t.ts >= T - PRE_WINDOW)
      .map((t) => ({ wallet: t.from, tx: t.txHash, ts: t.ts, tokenAmount: t.tokenAmount, volumeUsd: t.volumeUsd }));
  }
  const buys = await getMintBuys(mint, T - PRE_WINDOW, T, 60).catch(() => []);
  return buys
    .filter((b) => !W.has(b.wallet))
    .map((b) => ({ ...b, volumeUsd: b.tokenAmount * (priceAt(candles, b.ts) ?? 0) }));
}
