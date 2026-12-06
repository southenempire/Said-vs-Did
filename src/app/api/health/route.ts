import { connection } from "next/server";
import { ping } from "@/lib/coingecko";

// Confirms the server can reach CoinGecko with the key. Never returns the key.
export async function GET() {
  await connection(); // always run at request time, never at build
  try {
    const r = await ping();
    return Response.json({ ok: true, coingecko: r.gecko_says });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message.replace(/CG-[A-Za-z0-9]+/g, "CG-***") }, { status: 502 });
  }
}
