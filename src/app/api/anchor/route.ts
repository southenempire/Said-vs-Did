import { connection } from "next/server";
import { getReceipt, memoFor, setAnchor } from "@/lib/db";
import { latestBlockhash, txHasMemo, MEMO_PROGRAM } from "@/lib/anchor";

const SIG = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;

// GET ?id= : the memo to sign and a fresh blockhash (read with the server's RPC key).
export async function GET(req: Request) {
  await connection();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const r = await getReceipt(id).catch(() => null);
  if (!r) return Response.json({ error: "Unknown receipt" }, { status: 404 });
  if (r.anchor_signature) return Response.json({ anchored: r.anchor_signature });
  try {
    const bh = await latestBlockhash();
    return Response.json({ memo: memoFor(r.id, r.sha256), program: MEMO_PROGRAM, ...bh });
  } catch {
    return Response.json({ error: "Solana RPC unavailable, try again" }, { status: 502 });
  }
}

// POST { id, signature }: checks on-chain that the transaction carries this receipt's
// memo before recording it. Nobody can attach a signature that doesn't match.
export async function POST(req: Request) {
  const { id, signature } = (await req.json().catch(() => ({}))) as { id?: string; signature?: string };
  if (!id || !signature || !SIG.test(signature)) return Response.json({ error: "id and signature are required" }, { status: 400 });
  const r = await getReceipt(id).catch(() => null);
  if (!r) return Response.json({ error: "Unknown receipt" }, { status: 404 });
  if (r.anchor_signature) return Response.json({ anchored: r.anchor_signature });

  const memo = memoFor(r.id, r.sha256);
  for (let i = 0; i < 10; i++) {
    const state = await txHasMemo(signature, memo).catch(() => "pending" as const);
    if (state === "ok") {
      await setAnchor(r.id, signature);
      return Response.json({ anchored: signature });
    }
    if (state === "mismatch") return Response.json({ error: "That transaction does not carry this receipt's memo" }, { status: 422 });
    await new Promise((res) => setTimeout(res, 2000));
  }
  return Response.json({ error: "Transaction not confirmed yet. Try again in a minute." }, { status: 202 });
}
