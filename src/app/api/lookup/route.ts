import { connection } from "next/server";
import { findReceiptBySymbol } from "@/lib/db";
import { FEATURED } from "@/data/featured";

// GET ?symbol=THICC: the newest stored receipt for a cashtag, so a bare $TICKER on
// the home page opens a real receipt. 404 when there is none yet.
export async function GET(req: Request) {
  await connection();
  const symbol = new URL(req.url).searchParams.get("symbol")?.replace(/^\$/, "").trim() ?? "";
  if (!/^[A-Za-z0-9]{1,16}$/.test(symbol)) return Response.json({ error: "Give a ticker like $BONK" }, { status: 400 });
  const f = FEATURED.find((x) => x.symbol.toLowerCase() === symbol.toLowerCase());
  const r = (await findReceiptBySymbol(symbol).catch(() => null)) ?? (f ? { id: f.id, handle: f.handle } : null);
  if (!r) return Response.json({ error: "No receipt for that ticker yet" }, { status: 404 });
  return Response.json(r);
}
