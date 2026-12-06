import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { computeReceipt } from "@/lib/receipt";
import { getReceipt } from "@/lib/db";

// Space Grotesk Bold (SIL OFL), shipped with the route so the card matches the site.
const grotesk = readFile(join(process.cwd(), "src/app/api/og/fonts/SpaceGrotesk-Bold.ttf"));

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

  if (id) {
    const stored = await getReceipt(id).catch(() => null);
    if (!stored) return new Response("Unknown receipt", { status: 404 });
    T = stored.body.calledAt;
    handle = stored.call?.handle ?? null;
    symbol = stored.body.token.symbol;
    did = stored.body.receipt.verdict.split(" · ");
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

  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: "flex", fontFamily: "Space Grotesk" }}>
        <div style={{ width: 600, padding: "52px 48px", background: "#121212", color: "#fff", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 20, fontWeight: 600, color: "#8FADFF" }}>SAID</div>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 20 }}>
              <div style={{ width: 48, height: 48, borderRadius: 24, background: "#2B4BFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, fontWeight: 700 }}>
                {(handle ?? symbol).slice(0, 2).toUpperCase()}
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 22, fontWeight: 600 }}>{handle ? `@${handle}` : "A caller"}</div>
                <div style={{ fontSize: 16, color: "#BDBDBD" }}>{when}</div>
              </div>
            </div>
            <div style={{ marginTop: 26, fontSize: 40, fontWeight: 700, lineHeight: 1.2 }}>{`Buy $${symbol}.`}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 24, fontWeight: 700 }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: "#fff", display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 4 }}>
              <div style={{ width: 6, height: 6, borderRadius: 3, background: "#FF6A13" }} />
            </div>
            Said vs Did
          </div>
        </div>
        <div style={{ width: 600, padding: "52px 48px", background: "#FF6A13", color: "#121212", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>DID</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 14 }}>
              {did.map((l) => (
                <div key={l} style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.12 }}>{l}</div>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", fontSize: 16 }}>Data provided by CoinGecko</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Space Grotesk", data: await grotesk, weight: 700, style: "normal" }],
      headers: { "cache-control": "public, max-age=300" },
    },
  );
}
