import { Suspense } from "react";
import Link from "next/link";
import { CallForm } from "@/components/call-form";
import { Words } from "@/components/odo";
import { listLatestReceipts } from "@/lib/db";
import { fmtPct, short } from "@/lib/format";
import { CgCredit } from "@/components/cg-credit";

const why = "Every call leaves a trail onchain. We read the trail back to you, minute by minute, with the receipts.".split(" ");
const steps = [
  { t: "Read the call", d: "Exact post time, the token mint, the influencer and their sourced wallets.", c: "#2B4BFF" },
  { t: "Find their trades", d: "CoinGecko pool trades merged with Helius swaps, matched to those wallets.", c: "#2B4BFF" },
  { t: "Score the follower", d: "Buy at the first minute after the post: return at 1h, 24h, 7d and now.", c: "#FF6A13" },
  { t: "Anchor the receipt", d: "Its hash goes into a Solana Memo, so anyone can check it wasn't edited.", c: "var(--ink)" },
];

export default function Home() {
  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "72px max(5vw,16px) 56px" }}>
      <h1 className="display" style={{ margin: 0, fontSize: "clamp(40px,5.6vw,56px)", lineHeight: 1.02, letterSpacing: "-0.03em", fontWeight: 700, maxWidth: 800 }}>
        <Words text="They said buy. Here is what their wallet did." />
      </h1>
      <p className="rise" style={{ ["--d" as string]: ".15s", margin: "18px 0 0", fontSize: 18, color: "var(--mute)", maxWidth: 640 }}>
        Paste an influencer&apos;s token call. We read the post time, pull their publicly linked Solana wallets&apos; trades around it, and show how a follower who bought on the call would have done.
      </p>
      <CallForm />
      <section aria-labelledby="how" style={{ marginTop: 56 }}>
        <h2 id="how" className="display" style={{ margin: "0 0 18px", fontSize: 22, fontWeight: 700 }}>What happens when you paste</h2>
        <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 16 }}>
          {steps.map((s, i) => (
            <li key={s.t} className="rise" style={{ ["--d" as string]: `${0.4 + i * 0.08}s`, borderTop: `3px solid ${s.c}`, paddingTop: 14 }}>
              <strong style={{ display: "block", fontSize: 16 }}>{s.t}</strong>
              <span style={{ color: "var(--mute)", fontSize: 15 }}>{s.d}</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="Why" style={{ marginTop: 88 }}>
        <p className="display" style={{ margin: 0, fontWeight: 700, fontSize: "clamp(30px,4.4vw,54px)", lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          {why.map((w, i) => (
            <span key={i}><span className="scrub" style={{ ["--i" as string]: i }}>{w}</span> </span>
          ))}
        </p>
      </section>
      <section aria-labelledby="recent" style={{ marginTop: 56 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
          <h2 id="recent" className="display" style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Latest receipts</h2>
          <span style={{ fontSize: 13, color: "var(--mute)" }}><CgCredit /></span>
        </div>
        <Suspense fallback={<p style={{ color: "var(--mute)", margin: 0 }}>Loading…</p>}>
          <Latest />
        </Suspense>
      </section>
    </main>
  );
}

async function Latest() {
  const rows = await listLatestReceipts(6).catch(() => []);
  if (!rows.length) return <p style={{ color: "var(--mute)", margin: 0 }}>No receipts yet. Paste a call above to make the first one.</p>;
  return (
    <div>
      {rows.map((r, i) => {
        const v = r.follower_24h_pct;
        return (
          <Link key={r.id} href={`/r/${r.id}`} className="row rise" style={{ ["--d" as string]: `${(0.2 + i * 0.08).toFixed(2)}s`, display: "grid", gridTemplateColumns: "minmax(0,1.2fr) minmax(0,0.7fr) minmax(0,2fr) auto", gap: 16, alignItems: "center", padding: "14px 4px", borderBottom: "1px solid var(--line)", color: "var(--ink)", textDecoration: "none" }}>
            <span style={{ fontWeight: 600 }}>{r.call?.handle ? `@${r.call.handle}` : "Unknown caller"}</span>
            <span className="mono" style={{ fontSize: 14 }}>${r.call?.symbol ?? short(r.call?.mint ?? "")}</span>
            <span style={{ fontSize: 14, color: "var(--mute)" }}>{r.verdict}</span>
            <span className="mono" style={{ fontWeight: 600, fontSize: 15, whiteSpace: "nowrap", textAlign: "right", color: v == null ? "var(--mute)" : v < 0 ? "var(--did)" : "var(--said)" }}>
              {v == null ? "24h pending" : `${fmtPct(v)} at 24h`}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
