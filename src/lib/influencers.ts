import "server-only";
import { getInfluencer, sourcedWallets } from "./db";
import { findInfluencer, type Influencer } from "@/data/influencers";

/**
 * An influencer and their sourced wallets: Supabase first, then the seed file in
 * src/data/influencers.ts (used when Supabase is not configured, e.g. local dev).
 * Disputed wallets are left out.
 */
export async function lookupInfluencer(handle: string | null | undefined): Promise<Influencer | null> {
  if (!handle) return null;
  const db = await getInfluencer(handle).catch(() => null);
  if (db) {
    return {
      handle: db.handle,
      name: db.name,
      platform: db.platform,
      wallets: sourcedWallets(db).map((w) => ({ address: w.address, source: w.source, sourceUrl: w.source_url, addedAt: w.added_at })),
    };
  }
  return findInfluencer(handle);
}
