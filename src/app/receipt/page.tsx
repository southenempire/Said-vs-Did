import { Suspense } from "react";
import Link from "next/link";
import { computeReceipt, type ReceiptBundle } from "@/lib/receipt";
import { lookupInfluencer } from "@/lib/influencers";
import { saveReceipt } from "@/lib/db";
import { ReceiptBody, type StoredMeta } from "@/components/receipt-body";

export default function ReceiptPage({ searchParams }: PageProps<"/receipt">) {
  return (
    <div className="pagebg"><main style={{ maxWidth: 1160, margin: "0 auto", padding: "40px max(5vw,16px) 64px" }}>
      <Suspense fallback={<Loading />}>
        <ReceiptView searchParams={searchParams} />
      </Suspense>
    </main></div>
  );
}

function Loading() {
  return (
    <div className="card" style={{ padding: 32 }}>
      <p className="display" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Reading the chain…</p>
      <p style={{ color: "var(--mute)", margin: "6px 0 0" }}>Pulling pool candles and trades from CoinGecko and wallet swaps from Helius.</p>
    </div>
  );
}

async function ReceiptView({ searchParams }: { searchParams: PageProps<"/receipt">["searchParams"] }) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const mint = one("mint");
  const T = Date.parse(one("t"));
  const handle = one("h") || null;
  const postUrl = one("u") || null;
  const postText = one("x").slice(0, 280) || null;
  const wallets = one("w").split(",").filter(Boolean);
  if (!mint || Number.isNaN(T) || !wallets.length) {
    return <Problem text="This receipt link is missing the token, the call time or the wallets." />;
  }
  let b: ReceiptBundle;
  try {
    b = await computeReceipt({ mint, calledAt: T, wallets });
  } catch (e) {
    return <Problem text={`We couldn't build this receipt: ${(e as Error).message.replace(/CG-[A-Za-z0-9]+/g, "CG-***")}`} />;
  }
  // Store it, so it gets a permanent link, counts toward a scorecard (sourced wallets
  // only) and can be anchored. Storage failing never hides the receipt.
  const platform = postUrl ? (/^https:\/\/(x|twitter)\.com\//.test(postUrl) ? "x" : /^https:\/\/t\.me\//.test(postUrl) ? "telegram" : null) : null;
  const [inf, saved] = await Promise.all([
    lookupInfluencer(handle),
    saveReceipt({ bundle: b, handle, postUrl, postText: postText ?? undefined, platform, timeSource: platform === "x" ? "x_snowflake" : platform === "telegram" ? "telegram" : "entered" }).catch((e) => {
      console.error("saveReceipt failed:", (e as Error).message);
      return null;
    }),
  ]);
  const stored: StoredMeta | null = saved ? { id: saved.id, sha256: saved.sha256, anchorSignature: null, computedAt: new Date().toISOString() } : null;
  const shown = saved?.body ?? b;

  const ogQs = new URLSearchParams({ mint, t: new Date(T).toISOString(), w: wallets.join(",") });
  if (handle) ogQs.set("h", handle);
  const ogUrl = stored ? `/api/og?id=${stored.id}` : `/api/og?${ogQs}`;
  return <ReceiptBody b={shown} handle={handle} postUrl={postUrl} postText={postText} ogUrl={ogUrl} inf={inf} stored={stored} />;
}

export function Problem({ text }: { text: string }) {
  return (
    <div className="card" style={{ padding: 32 }}>
      <p style={{ margin: 0 }}>{text}</p>
      <Link href="/" className="btn-ghost" style={{ marginTop: 16 }}>Check another call</Link>
    </div>
  );
}

