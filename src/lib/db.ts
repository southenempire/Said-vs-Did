import "server-only";
import { createHash } from "node:crypto";
import { env } from "./env";
import type { ReceiptBundle } from "./receipt";

// Minimal Supabase client over PostgREST, server-only, using the service role key.
// No SDK: the app needs a handful of inserts and selects. When Supabase is not
// configured, every function is a no-op so the app still works without storage.

function cfg() {
  const url = env.supabaseUrl();
  const key = env.supabaseKey();
  return url && key ? { url: url.replace(/\/+$/, ""), key } : null;
}

export const dbEnabled = () => cfg() !== null;

async function rest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
  const c = cfg();
  if (!c) throw new Error("Supabase is not configured");
  const res = await fetch(`${c.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: c.key,
      authorization: `Bearer ${c.key}`,
      "content-type": "application/json",
      ...(init.prefer ? { prefer: init.prefer } : {}),
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Supabase ${res.status} on ${path.split("?")[0]}: ${(await res.text()).slice(0, 200)}`);
  return (res.status === 204 ? null : await res.json()) as T;
}

export type DbInfluencer = {
  id: string; handle: string; name: string; platform: "x" | "telegram"; avatar_url: string | null;
  wallets: { address: string; source: string; source_url: string; added_at: string; disputed: boolean }[];
};

export async function getInfluencer(handle: string): Promise<DbInfluencer | null> {
  if (!dbEnabled()) return null;
  const h = encodeURIComponent(handle.replace(/^@/, "").toLowerCase());
  const rows = await rest<DbInfluencer[]>(`influencers?handle=eq.${h}&select=*,wallets(address,source,source_url,added_at,disputed)`);
  return rows[0] ?? null;
}

/** Canonical JSON (sorted keys) so the same receipt always hashes the same. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function saveReceipt(input: {
  bundle: ReceiptBundle;
  handle: string | null;
  postUrl: string | null;
  postText?: string;
  platform: "x" | "telegram" | null;
  timeSource: "x_snowflake" | "telegram" | "entered";
}): Promise<{ id: string; sha256: string } | null> {
  if (!dbEnabled()) return null;
  const { bundle: b } = input;
  const inf = input.handle ? await getInfluencer(input.handle) : null;
  const [call] = await rest<{ id: string }[]>("calls?on_conflict=post_url,mint", {
    method: "POST",
    prefer: "return=representation,resolution=merge-duplicates",
    body: JSON.stringify({
      influencer_id: inf?.id ?? null,
      handle: input.handle,
      platform: input.platform,
      post_url: input.postUrl,
      post_text: input.postText ?? null,
      mint: b.token.address,
      symbol: b.token.symbol,
      called_at: new Date(b.calledAt).toISOString(),
      time_source: input.timeSource,
    }),
  });
  const hash = sha256(canonical(b));
  const [rec] = await rest<{ id: string }[]>("receipts", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      call_id: call.id,
      wallets: b.wallets,
      body: b,
      sha256: hash,
      verdict: b.receipt.verdict,
      follower_24h_pct: b.receipt.follower.returnsPct.h24,
      bought_before: b.receipt.insider.boughtBefore,
      sold_within_24h: b.receipt.insider.soldPct.h24 >= 1,
    }),
  });
  return { id: rec.id, sha256: hash };
}
