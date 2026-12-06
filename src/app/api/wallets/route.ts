import { submitWallet, SubmitError } from "@/lib/wallet-sourcing";
import { dbEnabled, type SourceKind } from "@/lib/db";

const KINDS: SourceKind[] = ["own_post", "bio", "sns", "tracker", "other"];

// POST { handle, address?, sourceKind, sourceUrl?, note? } -> { status, message }
export async function POST(req: Request) {
  if (!dbEnabled()) return Response.json({ error: "Storage is not configured" }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { handle?: string; address?: string; sourceKind?: SourceKind; sourceUrl?: string; note?: string };
  const handle = b.handle?.replace(/^@/, "").trim() ?? "";
  if (!/^[A-Za-z0-9_]{1,32}$/.test(handle)) return Response.json({ error: "Give the X handle" }, { status: 400 });
  if (!b.sourceKind || !KINDS.includes(b.sourceKind)) return Response.json({ error: "Pick where the wallet is shown" }, { status: 400 });
  try {
    return Response.json(await submitWallet({ handle, address: b.address, sourceKind: b.sourceKind, sourceUrl: b.sourceUrl, note: b.note }));
  } catch (e) {
    if (e instanceof SubmitError) return Response.json({ error: e.message }, { status: 400 });
    console.error("wallet submit failed:", (e as Error).message);
    return Response.json({ error: "Could not save that. Try again." }, { status: 500 });
  }
}
