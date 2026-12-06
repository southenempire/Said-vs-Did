import "server-only";
import { env } from "./env";
import { cacheGet, cacheSet } from "./db";
import { factsFromMint, type MintFacts, type ParsedMint } from "./mint-facts-parse";

export type { MintFacts };

/** Reads the mint once an hour at most. Never throws: a missing answer hides the row. */
export async function getMintFacts(mint: string): Promise<MintFacts | null> {
  const key = `mintfacts:${mint}`;
  const hit = await cacheGet<MintFacts>(key).catch(() => null);
  if (hit) return hit;
  try {
    const res = await fetch(env.solanaRpc(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [mint, { encoding: "jsonParsed", commitment: "confirmed" }] }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    const j = (await res.json()) as { result?: { value: ParsedMint | null } };
    const facts = factsFromMint(j.result?.value ?? null);
    if (facts) await cacheSet(key, facts, 3600).catch(() => {});
    return facts;
  } catch {
    return null;
  }
}
