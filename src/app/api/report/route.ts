import { reportWallet } from "@/lib/db";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// POST { address, reason, evidenceUrl? }: queues a "wrong wallet" report for review.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { address?: string; reason?: string; evidenceUrl?: string | null };
  const reason = (b.reason ?? "").trim();
  if (!b.address || !BASE58.test(b.address)) return Response.json({ error: "Unknown wallet" }, { status: 400 });
  if (reason.length < 5 || reason.length > 1000) return Response.json({ error: "Say what is wrong in 5 to 1000 characters" }, { status: 400 });
  const ev = b.evidenceUrl && /^https?:\/\//.test(b.evidenceUrl) ? b.evidenceUrl.slice(0, 500) : null;
  try {
    const ok = await reportWallet(b.address, reason, ev);
    return ok ? Response.json({ ok: true }) : Response.json({ error: "Reports are not available right now" }, { status: 503 });
  } catch {
    return Response.json({ error: "That wallet is not on our list" }, { status: 400 });
  }
}
