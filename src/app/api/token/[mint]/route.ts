import type { NextRequest } from "next/server";
import { CoinGeckoError, getTokenWithPools } from "@/lib/coingecko";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Confirms a mint on CoinGecko and lists its pools, deepest first.
export async function GET(_req: NextRequest, ctx: { params: Promise<{ mint: string }> }) {
  const { mint } = await ctx.params;
  if (!BASE58.test(mint)) return Response.json({ error: "Not a Solana address" }, { status: 400 });
  try {
    const { token, pools } = await getTokenWithPools(mint);
    return Response.json({ token: { address: token.address, name: token.name, symbol: token.symbol, image: token.image_url ?? null }, pools, attribution: "Data by CoinGecko" });
  } catch (e) {
    const status = e instanceof CoinGeckoError && e.status === 404 ? 404 : 502;
    return Response.json({ error: status === 404 ? "Token not found on CoinGecko" : "CoinGecko request failed" }, { status });
  }
}
