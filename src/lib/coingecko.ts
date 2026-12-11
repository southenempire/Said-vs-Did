import "server-only";
import { env } from "./env";
import { cacheGet, cacheSet } from "./db";

// Server-side CoinGecko Onchain client. The key is sent only from here, as the
// x-cg-pro-api-key header. Responses are cached so the demo never pays for the
// same call twice: an in-memory cache in front of the Supabase cg_cache table.

type CacheEntry = { body: unknown; fetchedAt: number; ttlS: number };
const memCache = new Map<string, CacheEntry>();

export class CoinGeckoError extends Error {
  constructor(public status: number, public path: string, message: string) {
    super(message);
  }
}

export async function cgGet<T>(
  path: string,
  params: Record<string, string | number | undefined> = {},
  ttlS = 60,
): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) qs.set(k, String(v));
  const key = qs.size ? `${path}?${qs}` : path;

  const hit = memCache.get(key);
  if (hit && Date.now() - hit.fetchedAt < hit.ttlS * 1000) return hit.body as T;
  // Shared cache only for answers worth keeping across instances (a minute or more).
  if (ttlS >= 60) {
    const stored = await cacheGet<T>(key);
    if (stored !== null) {
      memCache.set(key, { body: stored, fetchedAt: Date.now(), ttlS: Math.min(ttlS, 60) });
      return stored;
    }
  }

  const res = await fetch(`${env.coingeckoBase()}${key}`, {
    headers: { "x-cg-pro-api-key": env.coingeckoKey(), accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new CoinGeckoError(res.status, path, `CoinGecko ${res.status} on ${path}: ${text.slice(0, 200)}`);
  }
  const body = (await res.json()) as T;
  memCache.set(key, { body, fetchedAt: Date.now(), ttlS });
  if (ttlS >= 60) void cacheSet(key, body, ttlS);
  return body;
}

// ---- Typed wrappers for the endpoints in the build plan ----

export type Pool = {
  id: string; // e.g. "solana_<address>"
  address: string;
  name: string;
  dex: string | null;
  reserveUsd: number;
  createdAt: number | null; // unix ms
  baseTokenAddress: string;
  quoteTokenAddress: string;
};

type JsonApi<A> = { data: { id: string; type: string; attributes: A; relationships?: Record<string, { data: { id: string } | null }> } };

export async function getTokenWithPools(mint: string) {
  type TokenAttrs = { address: string; name: string; symbol: string; decimals: number; image_url?: string; price_usd?: string };
  type PoolAttrs = { address: string; name: string; reserve_in_usd?: string; pool_created_at?: string | null };
  const r = await cgGet<
    JsonApi<TokenAttrs> & {
      included?: { id: string; type: string; attributes: PoolAttrs; relationships?: Record<string, { data: { id: string } | null }> }[];
    }
  >(`/onchain/networks/solana/tokens/${mint}`, { include: "top_pools" }, 300);

  const pools: Pool[] = (r.included ?? [])
    .filter((x) => x.type === "pool")
    .map((p) => ({
      id: p.id,
      address: p.attributes.address,
      name: p.attributes.name,
      dex: p.relationships?.dex?.data?.id ?? null,
      reserveUsd: Number(p.attributes.reserve_in_usd ?? 0),
      createdAt: p.attributes.pool_created_at ? Date.parse(p.attributes.pool_created_at) : null,
      baseTokenAddress: stripNet(p.relationships?.base_token?.data?.id),
      quoteTokenAddress: stripNet(p.relationships?.quote_token?.data?.id),
    }))
    .sort((a, b) => b.reserveUsd - a.reserveUsd);

  return { token: r.data.attributes, pools };
}

export async function getTokenInfo(mint: string) {
  return cgGet<JsonApi<Record<string, unknown>>>(`/onchain/networks/solana/tokens/${mint}/info`, {}, 3600);
}

/** Candle: [unix seconds, open, high, low, close, volume] in USD. */
export type Candle = [number, number, number, number, number, number];

export async function getOhlcv(
  pool: string,
  opts: { timeframe?: "minute" | "hour" | "day" | "second"; aggregate?: number; beforeTs?: number; limit?: number; token?: string } = {},
): Promise<Candle[]> {
  const { timeframe = "minute", aggregate = 1, beforeTs, limit = 1000, token } = opts;
  const r = await cgGet<{ data: { attributes: { ohlcv_list: Candle[] } } }>(
    `/onchain/networks/solana/pools/${pool}/ohlcv/${timeframe}`,
    { aggregate, before_timestamp: beforeTs, limit, currency: "usd", token },
    // Candles fully in the past never change: cache them for a day.
    beforeTs && beforeTs < Date.now() / 1000 - 3600 ? 86400 : 60,
  );
  return [...r.data.attributes.ohlcv_list].sort((a, b) => a[0] - b[0]);
}

export type PoolTrade = {
  txHash: string;
  from: string; // tx_from_address: the wallet that sent the swap
  kind: "buy" | "sell";
  ts: number; // unix ms
  fromTokenAddress: string;
  toTokenAddress: string;
  fromAmount: number;
  toAmount: number;
  tokenAmount: number; // called-token units in this trade
  priceUsd: number; // USD price of the called token in this trade
  volumeUsd: number;
};

// Verified 6 Dec 2026 against the live API: /trades returns at most the latest 300
// trades of the pool. trading_period, page and before_timestamp do not page further
// back, so for a liquid pool 300 trades can be under an hour. trade_volume_in_usd_greater_than
// is the only lever: raising it reaches further back for the larger swaps. History
// for a wallet older than that comes from Helius, not from here.
// Field names verified: tx_from_address, kind, block_timestamp, price_from_in_usd,
// price_to_in_usd, volume_in_usd, is_anomalous. In a buy the called token is "to",
// in a sell it is "from".
export async function getPoolTrades(
  pool: string,
  tokenAddress: string,
  opts: { minVolumeUsd?: number } = {},
): Promise<PoolTrade[]> {
  type T = {
    tx_hash: string; tx_from_address: string; kind: "buy" | "sell"; block_timestamp: string;
    from_token_address: string; to_token_address: string; from_token_amount: string; to_token_amount: string;
    price_from_in_usd: string; price_to_in_usd: string; volume_in_usd: string; is_anomalous?: boolean;
  };
  const r = await cgGet<{ data: { attributes: T }[] }>(
    `/onchain/networks/solana/pools/${pool}/trades`,
    { token: tokenAddress, trade_volume_in_usd_greater_than: opts.minVolumeUsd },
    120,
  );
  return r.data
    .filter(({ attributes: a }) => !a.is_anomalous)
    .map(({ attributes: a }) => {
      const buy = a.kind === "buy";
      return {
        txHash: a.tx_hash,
        from: a.tx_from_address,
        kind: a.kind,
        ts: Date.parse(a.block_timestamp),
        fromTokenAddress: a.from_token_address,
        toTokenAddress: a.to_token_address,
        fromAmount: Number(a.from_token_amount),
        toAmount: Number(a.to_token_amount),
        tokenAmount: Number(buy ? a.to_token_amount : a.from_token_amount),
        priceUsd: Number(buy ? a.price_to_in_usd : a.price_from_in_usd),
        volumeUsd: Number(a.volume_in_usd),
      };
    });
}

/**
 * Latest trades plus a few volume-filtered passes, which reach further back in time
 * for the bigger swaps. Deduplicated by tx hash and side, oldest first.
 */
export async function getPoolTradesDeep(pool: string, tokenAddress: string, minVolumes = [0, 1_000, 10_000]): Promise<PoolTrade[]> {
  const lists = await Promise.all(minVolumes.map((v) => getPoolTrades(pool, tokenAddress, { minVolumeUsd: v || undefined })));
  const seen = new Map<string, PoolTrade>();
  for (const l of lists) for (const t of l) seen.set(`${t.txHash}:${t.kind}`, t);
  return [...seen.values()].sort((a, b) => a.ts - b.ts);
}

export async function getTokenPrices(mints: string[]): Promise<Record<string, number>> {
  const r = await cgGet<{ data: { attributes: { token_prices: Record<string, string> } } }>(
    `/onchain/simple/networks/solana/token_price/${mints.join(",")}`,
    {},
    30,
  );
  return Object.fromEntries(Object.entries(r.data.attributes.token_prices).map(([k, v]) => [k, Number(v)]));
}

export async function ping() {
  return cgGet<{ gecko_says: string }>("/ping", {}, 0);
}

function stripNet(id: string | undefined): string {
  return id ? id.replace(/^solana_/, "") : "";
}

export type TokenCandidate = {
  mint: string; symbol: string; name: string; image: string | null; listed: boolean;
  pool: string; poolName: string; reserveUsd: number; volume24hUsd: number; poolCreatedAt: string | null;
};

/**
 * Solana tokens whose symbol matches a $TICKER, from CoinGecko onchain pool search.
 * Pools created after the call are left out (the token could not have been the one
 * called). Ranked: tokens CoinGecko lists as a coin first, then by 24h volume summed
 * over their pools. Volume, not reserve, because reserve is easy to fake on a fresh pool.
 */
export async function searchSolanaTokens(ticker: string, calledAt?: number): Promise<TokenCandidate[]> {
  const q = ticker.replace(/^\$/, "").trim();
  if (!q) return [];
  type PoolAttrs = { address: string; name: string; reserve_in_usd?: string; volume_usd?: { h24?: string }; pool_created_at?: string };
  type TokAttrs = { address: string; name: string; symbol: string; image_url?: string | null; coingecko_coin_id?: string | null };
  const r = await cgGet<{
    data: { attributes: PoolAttrs; relationships?: Record<string, { data: { id: string } | null }> }[];
    included?: { id: string; type: string; attributes: TokAttrs }[];
  }>("/onchain/search/pools", { query: q, network: "solana", include: "base_token" }, 300);

  const tokens = new Map((r.included ?? []).filter((x) => x.type === "token").map((x) => [x.id, x.attributes]));
  const best = new Map<string, TokenCandidate>();
  for (const p of r.data) {
    const t = tokens.get(p.relationships?.base_token?.data?.id ?? "");
    if (!t || t.symbol.toLowerCase() !== q.toLowerCase()) continue;
    const created = p.attributes.pool_created_at ?? null;
    if (calledAt && created && Date.parse(created) > calledAt) continue;
    const vol = Number(p.attributes.volume_usd?.h24 ?? 0);
    const reserve = Number(p.attributes.reserve_in_usd ?? 0);
    const prev = best.get(t.address);
    const volume24hUsd = (prev?.volume24hUsd ?? 0) + vol;
    if (!prev || vol > (prev.volume24hUsd - 0)) {
      best.set(t.address, {
        mint: t.address, symbol: t.symbol, name: t.name, image: t.image_url ?? null, listed: !!t.coingecko_coin_id,
        pool: p.attributes.address, poolName: p.attributes.name, reserveUsd: reserve, volume24hUsd, poolCreatedAt: created,
      });
    } else {
      best.set(t.address, { ...prev, volume24hUsd });
    }
  }
  return [...best.values()].sort((a, b) => Number(b.listed) - Number(a.listed) || b.volume24hUsd - a.volume24hUsd).slice(0, 5);
}

export type TopHolder = { rank: number; address: string; label: string | null; percentage: number; valueUsd: number | null };

// Top holders now (CoinGecko onchain, Beta, paid plans). Not part of the hashed receipt.
export async function getTopHolders(mint: string, count = 20): Promise<{ holders: TopHolder[]; updatedAt: string | null }> {
  type Raw = { rank: number; address: string; label: string | null; percentage: string | null; value: string | null };
  const r = await cgGet<{ data: { attributes: { last_updated_at?: string; holders: Raw[] } } }>(
    `/onchain/networks/solana/tokens/${mint}/top_holders`, { holders: count }, 600,
  );
  const a = r.data.attributes;
  return {
    updatedAt: a.last_updated_at ?? null,
    holders: a.holders.map((h) => ({ rank: h.rank, address: h.address, label: h.label, percentage: Number(h.percentage ?? 0), valueUsd: h.value == null ? null : Number(h.value) })),
  };
}
