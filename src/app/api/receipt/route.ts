import { computeReceipt, ReceiptError } from "@/lib/receipt";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Body: { mint, calledAt (ISO), wallets: string[] }. Returns the receipt with the
// swaps behind it, so every number can be checked on-chain.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { mint?: string; calledAt?: string; wallets?: string[] };
  const T = body.calledAt ? Date.parse(body.calledAt) : NaN;
  const wallets = (body.wallets ?? []).filter((w) => BASE58.test(w)).slice(0, 10);
  if (!body.mint || !BASE58.test(body.mint)) return Response.json({ error: "mint must be a Solana address" }, { status: 400 });
  if (Number.isNaN(T) || T > Date.now()) return Response.json({ error: "calledAt must be a past ISO time" }, { status: 400 });
  if (!wallets.length) return Response.json({ error: "Give at least one wallet" }, { status: 400 });
  try {
    return Response.json(await computeReceipt({ mint: body.mint, calledAt: T, wallets }));
  } catch (e) {
    const status = e instanceof ReceiptError ? e.status : 502;
    const msg = (e as Error).message.replace(/CG-[A-Za-z0-9]+/g, "CG-***").replace(/api-key=[^&\s]+/g, "api-key=***");
    return Response.json({ error: msg }, { status });
  }
}
