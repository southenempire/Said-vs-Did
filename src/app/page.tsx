import { CallForm } from "@/components/call-form";
import { HomeHero } from "@/components/live-receipt";
import { FEATURED } from "@/data/featured";

const why = "Every call leaves a trail onchain. We read the trail back to you, minute by minute, with the receipts.".split(" ");
const steps = [
  { t: "Read the call", d: "Exact post time from the post ID, the token mint, the influencer and their sourced wallets.", c: "#2B4BFF" },
  { t: "Find their trades", d: "CoinGecko pool trades merged with Helius swaps, matched to those wallets.", c: "#2B4BFF" },
  { t: "Score the follower", d: "Buy at the first minute after the post: return at 1h, 24h, 7d and now.", c: "#FF6A13" },
  { t: "Anchor the receipt", d: "Its hash goes into a Solana Memo, so anyone can check it wasn't edited.", c: "var(--ink)" },
];

function Intro() {
  const w = (t: string, d: number, cls?: string) => (
    <span className="w"><span className={cls} style={{ ["--d" as string]: `${d}s` }}>{t}</span></span>
  );
  return (
    <>
      <span className="live-pill rise"><span className="live-dot" aria-hidden="true" />Real receipts from real calls</span>
      <h1 className="display" style={{ margin: "16px 0 0", fontSize: "clamp(42px,5.4vw,66px)", lineHeight: 1.0, letterSpacing: "-0.035em", fontWeight: 700 }}>
        {w("They", 0.08)} {w("said", 0.14, "hl-said")} {w("buy.", 0.2)}<br />
        {w("Their", 0.34)} {w("wallet", 0.4)} {w("sold.", 0.52, "hl-did")}
      </h1>
      <p className="rise" style={{ ["--d" as string]: ".15s", margin: "18px 0 0", fontSize: 19, color: "var(--mute)", maxWidth: 540 }}>
        Paste any influencer&apos;s token call. See if they bought before posting, how fast they sold, and what happened to everyone who followed.
      </p>
    </>
  );
}

export default function Home() {
  return (
    <main style={{ maxWidth: 1320, margin: "0 auto", padding: "48px max(5vw,16px) 56px" }}>
      <HomeHero featured={FEATURED} intro={<Intro />} form={<CallForm />} />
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
    </main>
  );
}
