import "server-only";
import { env } from "./env";
import { buysFromHelius, dropFrequentReceivers, swapsFromHelius, type HeliusTx } from "./helius-parse";
import type { Swap } from "./engine";

// Helius Enhanced Transactions: a wallet's history, newest first, parsed into swaps.
// Verified 6 Dec 2026: paging uses before-signature; gte-time / lte-time narrow the
// window, and when a search window holds no match Helius answers with an error that
// names the signature to continue from.

const BASE = "https://api.helius.xyz/v0";

type HeliusPage = HeliusTx[] | { error: string };

class RateLimited extends Error {
  constructor() {
    super("Helius 429 for wallet history");
  }
}

async function page(wallet: string, params: Record<string, string | number | undefined>): Promise<HeliusPage> {
  // No type filter: Helius labels some DEX buys TRANSFER; the parser decides what is a trade.
  const qs = new URLSearchParams({ "api-key": env.heliusKey(), limit: "100" });
  for (const [k, v] of Object.entries(params)) if (v !== undefined) qs.set(k, String(v));
  // Busy trader wallets need many pages in a row and hit Helius rate limits:
  // back off and retry before giving up on the page.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${BASE}/addresses/${wallet}/transactions?${qs}`, { cache: "no-store" });
    if (res.status === 429 && attempt < 4) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 800 * 2 ** attempt;
      await new Promise((r) => setTimeout(r, Math.min(wait, 8000)));
      continue;
    }
    if (res.status === 429) throw new RateLimited();
    if (!res.ok && res.status !== 404) throw new Error(`Helius ${res.status} for wallet history`);
    return (await res.json()) as HeliusPage;
  }
}

/**
 * Every swap of `wallet` touching `mint` between fromMs and toMs.
 * Stops after maxPages pages so one busy wallet cannot stall a receipt.
 */
export async function getWalletSwaps(
  wallet: string,
  mint: string,
  fromMs: number,
  toMs: number,
  maxPages = 20,
): Promise<{ swaps: Swap[]; complete: boolean }> {
  const out: Swap[] = [];
  let before: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    let r: HeliusPage;
    try {
      r = await page(wallet, {
        "before-signature": before,
        "gte-time": Math.floor(fromMs / 1000),
        "lte-time": Math.ceil(toMs / 1000),
      });
    } catch (e) {
      // Still rate limited after retries: keep what we have and mark it incomplete,
      // unless we have nothing at all.
      if (e instanceof RateLimited && i > 0) return { swaps: out, complete: false };
      throw e;
    }
    if (!Array.isArray(r)) {
      const next = r.error?.match(/before-signature` parameter set to ([1-9A-HJ-NP-Za-km-z]+)/)?.[1];
      if (!next) return { swaps: out, complete: true }; // nothing (more) in the window
      before = next;
      continue;
    }
    if (r.length === 0) return { swaps: out, complete: true };
    out.push(...swapsFromHelius(r, wallet, mint));
    before = r[r.length - 1].signature;
    if (r[r.length - 1].timestamp * 1000 < fromMs) return { swaps: out, complete: true };
  }
  return { swaps: out, complete: false };
}

/**
 * Buys of `mint` by any wallet between fromMs and toMs, newest first, from the mint's
 * own history. Used for "bought just before the post" when CoinGecko's recent trades
 * do not reach back to an older call.
 */
export async function getMintBuys(mint: string, fromMs: number, toMs: number, maxPages = 8) {
  const out: ReturnType<typeof buysFromHelius> = [];
  let before: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    let r: HeliusPage;
    try {
      r = await page(mint, { "before-signature": before, "gte-time": Math.floor(fromMs / 1000), "lte-time": Math.ceil(toMs / 1000) });
    } catch (e) {
      if (e instanceof RateLimited && i > 0) break;
      throw e;
    }
    if (!Array.isArray(r)) {
      const next = r.error?.match(/before-signature` parameter set to ([1-9A-HJ-NP-Za-km-z]+)/)?.[1];
      if (!next) break;
      before = next;
      continue;
    }
    if (r.length === 0) break;
    out.push(...buysFromHelius(r, mint).filter((b) => b.ts >= fromMs && b.ts < toMs));
    before = r[r.length - 1].signature;
    if (r[r.length - 1].timestamp * 1000 < fromMs) break;
  }
  return dropFrequentReceivers(out);
}
