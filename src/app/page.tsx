import { Suspense } from "react";
import { CallForm } from "@/components/call-form";
import { HeadlineFinding } from "@/components/headline-finding";
import { HomeHero } from "@/components/live-receipt";
import { SaidDidStory } from "@/components/said-did-story";
import { FEATURED } from "@/data/featured";

const why = "Every call leaves a trail onchain. We read the trail back to you, minute by minute, with the receipts.".split(" ");
const steps = [
  { t: "Read the call", d: "Exact post time from the post ID, the token mint, the influencer and their sourced wallets." },
  { t: "Find their trades", d: "CoinGecko pool trades merged with Helius swaps, matched to those wallets." },
  { t: "Score the follower", d: "Buy at the first minute after the post: return at 1h, 24h, 7d and now." },
  { t: "Anchor the receipt", d: "Its hash goes into a Solana Memo, so anyone can check it wasn't edited." },
];

export default function Home() {
  return (
    <main style={{ maxWidth: 1240, margin: "0 auto", padding: "44px max(5vw,16px) 56px" }}>
      <SaidDidStory f={FEATURED[0]} form={<CallForm />} />
      <Suspense fallback={null}>
        <HeadlineFinding />
      </Suspense>
      <HomeHero featured={FEATURED} />
      <section aria-labelledby="how" style={{ marginTop: 56 }}>
        <h2 id="how" className="display" style={{ margin: "0 0 18px", fontSize: 22, fontWeight: 700 }}>What happens when you paste</h2>
        <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 16 }}>
          {steps.map((s, i) => (
            <li key={s.t} className="rise" style={{ ["--d" as string]: `${0.4 + i * 0.08}s`, borderTop: "1px solid var(--ink)", paddingTop: 14 }}>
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
