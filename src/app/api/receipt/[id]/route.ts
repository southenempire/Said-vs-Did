import { connection } from "next/server";
import { canonical, getReceipt, memoFor, sha256 } from "@/lib/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET: the stored receipt exactly as it was hashed (canonical JSON, sorted keys).
// `curl -s <this url> | shasum -a 256` gives the hash in the receipt's Solana memo,
// so anyone can check a receipt without trusting this site.
export async function GET(_req: Request, ctx: RouteContext<"/api/receipt/[id]">) {
  await connection();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return Response.json({ error: "Unknown receipt" }, { status: 404 });
  const r = await getReceipt(id).catch(() => null);
  if (!r) return Response.json({ error: "Unknown receipt" }, { status: 404 });
  const text = canonical(r.body);
  if (sha256(text) !== r.sha256) console.error(`receipt ${id}: stored body no longer hashes to its sha256`);
  return new Response(text, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-receipt-sha256": r.sha256,
      "x-receipt-memo": memoFor(r.id, r.sha256),
      ...(r.anchor_signature ? { "x-receipt-anchor": r.anchor_signature } : {}),
      "cache-control": "public, max-age=300",
    },
  });
}
