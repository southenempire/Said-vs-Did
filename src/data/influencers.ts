// Seed list of influencers and the wallets they publicly linked to themselves.
// Every wallet needs a source (their own post, a public on-chain name, a reputable
// investigation). No source, no entry: we never guess who owns a wallet.
// Moves to the Supabase `influencers` and `wallets` tables once that is set up.

export type Influencer = {
  handle: string; // lowercase, no @
  name: string;
  platform: "x" | "telegram";
  wallets: { address: string; source: string; sourceUrl: string; addedAt: string }[];
};

export const INFLUENCERS: Influencer[] = [];

export function findInfluencer(handle: string | null | undefined): Influencer | null {
  if (!handle) return null;
  const h = handle.replace(/^@/, "").toLowerCase();
  return INFLUENCERS.find((i) => i.handle === h) ?? null;
}
