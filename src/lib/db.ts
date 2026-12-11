import "server-only";
import { createHash } from "node:crypto";
import { env } from "./env";
import type { ReceiptBundle } from "./receipt";

// Minimal Supabase client over PostgREST, server-only, using the service role key.
// No SDK: the app needs a handful of inserts and selects. When Supabase is not
// configured, reads return empty and writes are skipped, so the app still runs.

function cfg() {
  const url = env.supabaseUrl();
  const key = env.supabaseKey();
  return url && key ? { url: url.replace(/\/+$/, ""), key } : null;
}

export const dbEnabled = () => cfg() !== null;

async function rest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
  const c = cfg();
  if (!c) throw new Error("Supabase is not configured");
  const { prefer, ...rest } = init;
  const res = await fetch(`${c.url}/rest/v1/${path}`, {
    ...rest,
    headers: {
      apikey: c.key,
      authorization: `Bearer ${c.key}`,
      "content-type": "application/json",
      ...(prefer ? { prefer } : {}),
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase ${res.status} on ${path.split("?")[0]}: ${(await res.text()).slice(0, 200)}`);
  if (res.status === 204) return null as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

const enc = encodeURIComponent;
const normHandle = (h: string) => h.replace(/^@/, "").trim().toLowerCase();

// ---------- influencers and wallets ----------

export type DbWallet = { address: string; source: string; source_url: string; added_at: string; disputed: boolean; tier?: "verified" | "listed" };
export type DbInfluencer = {
  id: string; handle: string; name: string; platform: "x" | "telegram"; avatar_url: string | null;
  wallets: DbWallet[];
};

export async function getInfluencer(handle: string): Promise<DbInfluencer | null> {
  if (!dbEnabled()) return null;
  const rows = await rest<DbInfluencer[]>(
    `influencers?handle=eq.${enc(normHandle(handle))}&select=*,wallets(address,source,source_url,added_at,disputed,tier)`,
  );
  return rows[0] ?? null;
}

/** Undisputed, sourced wallets of an influencer, or [] when we have none. */
export const sourcedWallets = (inf: DbInfluencer | null) => (inf?.wallets ?? []).filter((w) => !w.disputed);

export type InfluencerStats = {
  id: string; handle: string; name: string; platform: "x" | "telegram"; avatar_url: string | null;
  calls: number; median_follower_24h_pct: number | null; bought_before: number; sold_within_24h: number;
  median_first_sell_min: number | null; first_call_at: string | null; last_call_at: string | null; wallets: number;
};

export async function listStats(): Promise<InfluencerStats[]> {
  if (!dbEnabled()) return [];
  return rest<InfluencerStats[]>("influencer_stats?select=*&calls=gt.0&order=calls.desc,handle.asc&limit=500");
}

export async function getStats(handle: string): Promise<InfluencerStats | null> {
  if (!dbEnabled()) return null;
  const rows = await rest<InfluencerStats[]>(`influencer_stats?handle=eq.${enc(normHandle(handle))}&select=*`);
  return rows[0] ?? null;
}

export type InfluencerReceipt = {
  receipt_id: string; mint: string; symbol: string | null; called_at: string; post_url: string | null;
  verdict: string; follower_24h_pct: number | null; bought_before: boolean; sold_within_24h: boolean;
  first_sell_after_min: number | null; anchor_signature: string | null;
};

export async function listInfluencerReceipts(influencerId: string, limit = 50): Promise<InfluencerReceipt[]> {
  if (!dbEnabled()) return [];
  return rest<InfluencerReceipt[]>(
    `influencer_receipts?influencer_id=eq.${enc(influencerId)}&select=receipt_id,mint,symbol,called_at,post_url,verdict,follower_24h_pct,bought_before,sold_within_24h,first_sell_after_min,anchor_signature&order=called_at.desc&limit=${limit}`,
  );
}

/** One row per stored receipt, for the home page's headline finding (see findings.ts). */
export async function listCallFacts(): Promise<import("./findings").CallFact[]> {
  if (!dbEnabled()) return [];
  const out: import("./findings").CallFact[] = [];
  const page = 1000;
  for (let offset = 0; ; offset += page) {
    const rows = await rest<import("./findings").CallFact[]>(
      `receipts?select=call_id,computed_at,follower_24h_pct,bought_before,sold_within_24h,sourced,call:calls(handle)&order=computed_at.desc,id.asc&limit=${page}&offset=${offset}`,
    );
    out.push(...rows);
    if (rows.length < page) return out;
  }
}

export async function reportWallet(address: string, reason: string, evidenceUrl: string | null): Promise<boolean> {
  if (!dbEnabled()) return false;
  await rest("wallet_reports", {
    method: "POST",
    prefer: "return=minimal",
    body: JSON.stringify({ address, reason, evidence_url: evidenceUrl }),
  });
  return true;
}

// ---------- receipts ----------

/** Canonical JSON (sorted keys) so the same receipt always hashes the same. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const memoFor = (id: string, hash: string) => `svd:v1:${id}:${hash}`;

export type StoredReceipt = {
  id: string; sha256: string; computed_at: string; anchor_signature: string | null; anchored_at: string | null;
  sourced: boolean; body: ReceiptBundle;
  call: { handle: string | null; platform: "x" | "telegram" | null; post_url: string | null; post_text: string | null; time_source: string };
};

export async function getReceipt(id: string): Promise<StoredReceipt | null> {
  if (!dbEnabled() || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await rest<StoredReceipt[]>(
    `receipts?id=eq.${enc(id)}&select=id,sha256,computed_at,anchor_signature,anchored_at,sourced,body,call:calls(handle,platform,post_url,post_text,time_source)`,
  );
  return rows[0] ?? null;
}

const REUSE_MS = 15 * 60_000; // a receipt opened again within 15 minutes is not stored twice

export async function saveReceipt(input: {
  bundle: ReceiptBundle;
  handle: string | null;
  postUrl: string | null;
  postText?: string;
  platform: "x" | "telegram" | null;
  timeSource: "x_snowflake" | "telegram" | "entered";
}): Promise<{ id: string; sha256: string; sourced: boolean; body: ReceiptBundle } | null> {
  if (!dbEnabled()) return null;
  const { bundle: b } = input;
  const handle = input.handle ? normHandle(input.handle) : null;
  if (handle && input.platform) await ensureInfluencer(handle, input.platform);
  const inf = handle ? await getInfluencer(handle) : null;
  // Counts toward the influencer's record only if every wallet is one of their sourced ones.
  const theirs = new Set(sourcedWallets(inf).map((w) => w.address));
  const sourced = !!inf && b.wallets.length > 0 && b.wallets.every((w) => theirs.has(w));

  // Calls without a post link (contract address entered by hand) get a stable key so
  // the same call is not stored twice.
  const postUrl = input.postUrl ?? `entered:${handle ?? "anon"}:${b.calledAt}`;
  const [call] = await rest<{ id: string }[]>("calls?on_conflict=post_url,mint", {
    method: "POST",
    prefer: "return=representation,resolution=merge-duplicates",
    body: JSON.stringify({
      influencer_id: inf?.id ?? null,
      handle,
      platform: input.platform,
      post_url: postUrl,
      post_text: input.postText ?? null,
      mint: b.token.address,
      symbol: b.token.symbol,
      called_at: new Date(b.calledAt).toISOString(),
      time_source: input.timeSource,
    }),
  });

  if (handle && b.preCallBuys?.length) {
    await savePreCallBuys(call.id, handle, b.token.address, b.calledAt, b.preCallBuys).catch((e) =>
      console.error("savePreCallBuys failed:", (e as Error).message),
    );
  }

  const wallets = [...b.wallets].sort();
  const since = new Date(Date.now() - REUSE_MS).toISOString();
  // Reused receipts come back with their stored body, so the page shows exactly the
  // numbers behind the id and hash a user may anchor.
  const recent = await rest<{ id: string; sha256: string; sourced: boolean; body: ReceiptBundle }[]>(
    `receipts?call_id=eq.${call.id}&wallets=eq.${enc(`{${wallets.join(",")}}`)}&computed_at=gte.${enc(since)}&select=id,sha256,sourced,body&order=computed_at.desc&limit=1`,
  );
  if (recent[0]) return recent[0];

  const { preCallBuys: _pre, ...rest_ } = b;
  void _pre;
  const body = { ...rest_, wallets };
  const hash = sha256(canonical(body));
  const [rec] = await rest<{ id: string }[]>("receipts", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      call_id: call.id,
      wallets,
      body,
      sha256: hash,
      verdict: b.receipt.verdict,
      follower_24h_pct: b.receipt.follower.returnsPct.h24,
      bought_before: b.receipt.insider.boughtBefore,
      sold_within_24h: b.receipt.insider.soldPct.h24 >= 1,
      first_sell_after_min: b.receipt.insider.firstSellAfterCallMin,
      sourced,
    }),
  });
  return { id: rec.id, sha256: hash, sourced, body };
}

export async function setAnchor(id: string, signature: string): Promise<void> {
  await rest(`receipts?id=eq.${enc(id)}&anchor_signature=is.null`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: JSON.stringify({ anchor_signature: signature, anchored_at: new Date().toISOString() }),
  });
}

// ---------- CoinGecko response cache ----------

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!dbEnabled()) return null;
  try {
    const rows = await rest<{ body: T; fetched_at: string; ttl_s: number }[]>(`cg_cache?key=eq.${enc(key)}&select=body,fetched_at,ttl_s`);
    const r = rows[0];
    if (!r || Date.now() - Date.parse(r.fetched_at) > r.ttl_s * 1000) return null;
    return r.body;
  } catch {
    return null; // the cache must never break a receipt
  }
}

export async function cacheSet(key: string, body: unknown, ttlS: number): Promise<void> {
  if (!dbEnabled()) return;
  try {
    await rest("cg_cache?on_conflict=key", {
      method: "POST",
      prefer: "return=minimal,resolution=merge-duplicates",
      body: JSON.stringify({ key, body, ttl_s: ttlS, fetched_at: new Date().toISOString() }),
    });
  } catch {
    /* best effort */
  }
}

export type LatestReceipt = {
  id: string; verdict: string; follower_24h_pct: number | null; computed_at: string;
  call: { handle: string | null; symbol: string | null; mint: string } | null;
};

/** Newest stored receipts for the home page. */
export async function listLatestReceipts(limit = 6): Promise<LatestReceipt[]> {
  if (!dbEnabled()) return [];
  const rows = await rest<LatestReceipt[]>(
    `receipts?select=id,verdict,follower_24h_pct,computed_at,call:calls(handle,symbol,mint)&order=computed_at.desc&limit=${limit * 3}`,
  );
  // One row per call: the newest receipt.
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = `${r.call?.handle}:${r.call?.mint}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, limit);
}

// ---------- wallet sourcing ----------

export type SourceKind = "own_post" | "bio" | "sns" | "tracker" | "other";

/** Creates the influencer row if new; never overwrites a name or platform. */
async function ensureInfluencer(handle: string, platform: "x" | "telegram"): Promise<void> {
  await rest("influencers?on_conflict=handle", {
    method: "POST",
    prefer: "return=minimal,resolution=ignore-duplicates",
    body: JSON.stringify({ handle, name: handle, platform }),
  });
}

/** Adds a wallet to an influencer (creating the influencer if new). Only call with a public source. */
export async function addSourcedWallet(input: {
  handle: string; address: string; source: string; sourceUrl: string; tier: "verified" | "listed"; platform?: "x" | "telegram";
}): Promise<void> {
  const handle = normHandle(input.handle);
  // Create the influencer only if new: never overwrite an existing name or platform.
  await rest("influencers?on_conflict=handle", {
    method: "POST",
    prefer: "return=minimal,resolution=ignore-duplicates",
    body: JSON.stringify({ handle, name: handle, platform: input.platform ?? "x" }),
  });
  const [inf] = await rest<{ id: string }[]>(`influencers?handle=eq.${enc(handle)}&select=id`);
  await rest("wallets?on_conflict=address", {
    method: "POST",
    prefer: "return=minimal,resolution=ignore-duplicates",
    body: JSON.stringify({ address: input.address, influencer_id: inf.id, source: input.source, source_url: input.sourceUrl, tier: input.tier }),
  });
}

export async function saveSubmission(input: {
  handle: string; address: string; sourceKind: SourceKind; sourceUrl: string; note: string | null;
  status: "pending" | "approved"; checkResult: string;
}): Promise<void> {
  await rest("wallet_submissions?on_conflict=handle,address,source_url", {
    method: "POST",
    prefer: "return=minimal,resolution=merge-duplicates",
    body: JSON.stringify({
      handle: normHandle(input.handle), address: input.address, source_kind: input.sourceKind, source_url: input.sourceUrl,
      note: input.note, status: input.status, check_result: input.checkResult,
      reviewed_at: input.status === "approved" ? new Date().toISOString() : null,
    }),
  });
}

export type PendingSubmission = { id: string; address: string; source_kind: SourceKind; source_url: string; created_at: string };
export async function listPendingSubmissions(handle: string): Promise<PendingSubmission[]> {
  if (!dbEnabled()) return [];
  return rest<PendingSubmission[]>(
    `wallet_submissions?handle=eq.${enc(normHandle(handle))}&status=eq.pending&select=id,address,source_kind,source_url,created_at&order=created_at.desc&limit=20`,
  );
}

export type PreCallBuy = { wallet: string; tx: string; ts: number; tokenAmount: number; volumeUsd: number };

export async function savePreCallBuys(callId: string, handle: string, mint: string, calledAt: number, buys: PreCallBuy[]): Promise<void> {
  if (!buys.length) return;
  await rest("pre_call_buys?on_conflict=call_id,tx,wallet", {
    method: "POST",
    prefer: "return=minimal,resolution=ignore-duplicates",
    body: JSON.stringify(buys.map((b) => ({
      call_id: callId, handle: normHandle(handle), mint, wallet: b.wallet, tx: b.tx, ts: new Date(b.ts).toISOString(),
      minutes_before: Math.round(((calledAt - b.ts) / 60000) * 10) / 10, token_amount: b.tokenAmount, volume_usd: b.volumeUsd,
    }))),
  });
}

export type SuspectedWallet = {
  handle: string; wallet: string; tokens_hit: number; calls_hit: number; tokens_called: number;
  evidence: { call_id: string; mint: string; tx: string; ts: string; minutes_before: number; volume_usd: number | null }[];
};
export async function listSuspected(handle: string): Promise<SuspectedWallet[]> {
  if (!dbEnabled()) return [];
  return rest<SuspectedWallet[]>(
    `suspected_wallets?handle=eq.${enc(normHandle(handle))}&select=*&order=tokens_hit.desc&limit=12`,
  );
}

/** Newest stored receipt for a $TICKER, for the home page's cashtag search. */
export async function findReceiptBySymbol(symbol: string): Promise<{ id: string; handle: string | null } | null> {
  if (!dbEnabled() || !/^[A-Za-z0-9]{1,16}$/.test(symbol)) return null;
  const rows = await rest<{ id: string; call: { handle: string | null } | null }[]>(
    `receipts?select=id,call:calls!inner(handle,symbol)&call.symbol=ilike.${enc(symbol)}&order=computed_at.desc&limit=1`,
  );
  return rows[0] ? { id: rows[0].id, handle: rows[0].call?.handle ?? null } : null;
}

// Wallets that bought this token in the 30 minutes before any saved call of it.
export async function preCallBuyersForMint(mint: string): Promise<Set<string>> {
  if (!dbEnabled()) return new Set();
  const rows = await rest<{ wallet: string }[]>(`pre_call_buys?mint=eq.${enc(mint)}&select=wallet&limit=1000`).catch(() => []);
  return new Set(rows.map((r) => r.wallet));
}
