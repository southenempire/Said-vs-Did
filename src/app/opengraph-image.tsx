import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE_HOST } from "@/lib/site";

export const alt = "Said vs Did: they said buy, here is what their wallet did";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Site-wide share card, used wherever a page has no card of its own.
export default async function Image() {
  const font = await readFile(join(process.cwd(), "src/app/api/og/fonts/SpaceGrotesk-Bold.ttf"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#F5F5F3", padding: 72, fontFamily: "Grotesk" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="76" height="76" viewBox="2 2 24 24"><rect x="2" y="2" width="24" height="24" rx="6" fill="#121212" /><path d="M8 11h7M8 17h12" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" /><circle cx="20" cy="11" r="2.2" fill="#FF6A13" /></svg>
          <div style={{ fontSize: 48, color: "#121212" }}>Said vs Did</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 76, lineHeight: 1.04, color: "#121212", letterSpacing: -2 }}>
            <span>They said buy.</span>
            <span style={{ color: "#FF6A13" }}>Here is what their wallet did.</span>
          </div>
          <div style={{ fontSize: 30, color: "#55555A" }}>Onchain receipts for influencer token calls on Solana</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: "#55555A" }}>
          <span>{SITE_HOST}</span>
          <span>Data provided by CoinGecko</span>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Grotesk", data: font, weight: 700, style: "normal" }] },
  );
}
