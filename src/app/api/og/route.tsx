import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { computeReceipt } from "@/lib/receipt";
import { getReceipt } from "@/lib/db";

// Fonts (all SIL OFL), shipped with the route so the card matches the site.
const font = (f: string) => readFile(join(process.cwd(), "src/app/api/og/fonts", f));
const fonts = Promise.all([
  font("SpaceGrotesk-Bold.ttf"), font("SpaceGrotesk-Medium.woff"), font("Inter-Regular.woff"), font("Inter-SemiBold.woff"), font("JetBrainsMono-Regular.woff"),
]);
const SITE = process.env.SITE_URL ?? "https://said-vs-did-tau.vercel.app";

// 1200×630 share card for X: SAID on the left, DID on the right, as in ShareCard.dc.html.
// Query: ?id=<stored receipt id>, or the same as /receipt (mint, t, w, h).
export async function GET(req: Request) {
  await connection();
  const sp = new URL(req.url).searchParams;
  const id = sp.get("id");
  let T = Date.parse(sp.get("t") ?? "");
  let handle = sp.get("h");
  let symbol = "?";
  let did: string[] = ["Receipt unavailable"];
  let quote: string | null = null;
  let memo: string | null = null;
  let link: string | null = null;

  if (id) {
    const stored = await getReceipt(id).catch(() => null);
    if (!stored) return new Response("Unknown receipt", { status: 404 });
    T = stored.body.calledAt;
    handle = stored.call?.handle ?? null;
    symbol = stored.body.token.symbol;
    did = stored.body.receipt.verdict.split(" · ");
    quote = stored.call?.post_text?.trim() || null;
    memo = stored.anchor_signature ?? null;
    link = SITE.replace(/^https?:\/\//, "");
  } else {
    const mint = sp.get("mint") ?? "";
    const wallets = (sp.get("w") ?? "").split(",").filter(Boolean).slice(0, 10);
    if (!mint || Number.isNaN(T) || !wallets.length) return new Response("Missing id, or mint, t and w", { status: 400 });
    try {
      const b = await computeReceipt({ mint, calledAt: T, wallets });
      symbol = b.token.symbol;
      did = b.receipt.verdict.split(" · ");
    } catch {
      /* render the card with the fallback line rather than a broken image */
    }
  }
  const when = new Date(T).toISOString().slice(0, 16).replace("T", " · ") + " UTC";
  const said = quote ? `“${quote.length > 120 ? quote.slice(0, 117).trimEnd() + "…" : quote}”` : `Buy $${symbol}.`;
  const [gBold, gMed, iReg, iSemi, mono] = await fonts;

  // Layout as in ShareCard.dc.html: dark SAID half, dashed divider, orange DID half.
  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: "flex", background: "#121212", color: "#FFFFFF", fontFamily: "Inter" }}>
        <div style={{ width: 600, padding: "52px 48px", display: "flex", flexDirection: "column", justifyContent: "space-between", borderRight: "2px dashed #3A3A3A" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 20, color: "#BDBDBD" }}>SAID</div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 6 }}>
              <div style={{ width: 48, height: 48, borderRadius: 24, background: "#2B4BFF", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Grotesk", fontWeight: 700, fontSize: 20 }}>
                {(handle ?? symbol).slice(0, 2).toUpperCase()}
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 22, fontWeight: 600 }}>{handle ? `@${handle}` : "A caller"}</div>
                <div style={{ fontSize: 16, color: "#BDBDBD" }}>{when}</div>
              </div>
            </div>
            <div style={{ marginTop: 26, fontFamily: "Grotesk", fontWeight: 500, fontSize: 32, lineHeight: 1.25 }}>{said}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <svg width="32" height="32" viewBox="0 0 28 28"><rect x="2" y="2" width="24" height="24" rx="6" fill="#FFFFFF" /><path d="M8 11h7M8 17h12" stroke="#121212" strokeWidth="2.4" strokeLinecap="round" /><circle cx="20" cy="11" r="2.2" fill="#FF6A13" /></svg>
            <span style={{ fontFamily: "Grotesk", fontWeight: 700, fontSize: 24 }}>Said vs Did</span>
          </div>
        </div>
        <div style={{ width: 600, padding: "52px 48px", background: "#FF6A13", color: "#121212", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>DID</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 14 }}>
              {did.map((l) => (
                <div key={l} style={{ fontFamily: "Grotesk", fontWeight: 700, fontSize: 34, lineHeight: 1.12 }}>{l}</div>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, fontFamily: "Mono", fontSize: 15 }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span>{memo ? "Anchored on Solana" : "Not yet anchored"}</span>
              <span>{memo ? `memo ${memo.slice(0, 4)}…${memo.slice(-4)}` : "receipt hash on the page"}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <span>Data provided by CoinGecko</span>
              {link && <span>{link}</span>}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Grotesk", data: gBold, weight: 700, style: "normal" },
        { name: "Grotesk", data: gMed, weight: 500, style: "normal" },
        { name: "Inter", data: iReg, weight: 400, style: "normal" },
        { name: "Inter", data: iSemi, weight: 600, style: "normal" },
        { name: "Mono", data: mono, weight: 400, style: "normal" },
      ],
      headers: { "cache-control": "public, max-age=300" },
    },
  );
}
