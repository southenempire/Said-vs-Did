import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getReceipt } from "@/lib/db";
import { lookupInfluencer } from "@/lib/influencers";
import { ReceiptBody } from "@/components/receipt-body";

// A stored receipt: exactly the numbers that were hashed, never recomputed.
export async function generateMetadata({ params }: PageProps<"/r/[id]">): Promise<Metadata> {
  const { id } = await params;
  const r = await getReceipt(id).catch(() => null);
  if (!r) return { title: "Receipt" };
  const who = r.call?.handle ? `@${r.call.handle}` : "A caller";
  const title = `${who} called $${r.body.token.symbol}. Here is what their wallet did.`;
  return {
    title: { absolute: title },
    description: r.body.receipt.verdict,
    openGraph: { title, description: r.body.receipt.verdict, images: [`/api/og?id=${r.id}`] },
    twitter: { card: "summary_large_image", title, images: [`/api/og?id=${r.id}`] },
  };
}

export default function StoredReceiptPage({ params }: PageProps<"/r/[id]">) {
  return (
    <div className="pagebg"><main style={{ maxWidth: 1160, margin: "0 auto", padding: "40px max(5vw,16px) 64px" }}>
      <Suspense fallback={<p style={{ color: "var(--mute)" }}>Loading the receipt…</p>}>
        <Stored params={params} />
      </Suspense>
    </main></div>
  );
}

async function Stored({ params }: { params: PageProps<"/r/[id]">["params"] }) {
  const { id } = await params;
  const r = await getReceipt(id);
  if (!r) notFound();
  const handle = r.call?.handle ?? null;
  const inf = await lookupInfluencer(handle);
  return (
    <>
      <p className="mono" style={{ margin: "0 0 16px", fontSize: 13, color: "var(--mute)" }}>
        Receipt {r.id.slice(0, 8)} · computed {new Date(r.computed_at).toUTCString().replace("GMT", "UTC")}
      </p>
      <ReceiptBody
        b={r.body}
        handle={handle}
        postUrl={r.call?.post_url?.startsWith("http") ? r.call.post_url : null}
        postText={r.call?.post_text}
        ogUrl={`/api/og?id=${r.id}`}
        inf={inf}
        stored={{ id: r.id, sha256: r.sha256, anchorSignature: r.anchor_signature, computedAt: r.computed_at }}
      />
    </>
  );
}
