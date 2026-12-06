import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getReceipt, type StoredReceipt } from "@/lib/db";
import { fmtAmount, fmtPct, fmtRel, fmtUsd, short } from "@/lib/format";
import { ReceiptChart } from "@/components/receipt-chart";

// Receipt story: the same stored receipt replayed in steps as you scroll
// (ReceiptStory.dc.html). Each step only shows what had happened by then.
export default function StoryPage({ params }: PageProps<"/r/[id]/story">) {
  return (
    <main style={{ maxWidth: 1180, margin: "0 auto", padding: "56px max(5vw,16px) 64px" }}>
      <Suspense fallback={<p style={{ color: "var(--mute)" }}>Loading the story…</p>}>
        <Story params={params} />
      </Suspense>
    </main>
  );
}

const hm = (t: number) => new Date(t).toISOString().slice(11, 16);
const hms = (t: number) => new Date(t).toISOString().slice(11, 19);
const DAY = 86_400_000;

type Step = { at: string; title: string; text: React.ReactNode; facts: [string, React.ReactNode][]; upTo: number | null };

function buildSteps(r: StoredReceipt): Step[] {
  const b = r.body;
  const T = b.calledAt;
  const i = b.receipt.insider;
  const f = b.receipt.follower;
  const sym = `$${b.token.symbol}`;
  const who = r.call?.handle ? `@${r.call.handle}` : "the caller";
  const buys = b.swaps.filter((s) => s.side === "buy" && s.ts < T).sort((a, c) => a.ts - c.ts);
  const sells = b.swaps.filter((s) => s.side === "sell" && s.ts >= T).sort((a, c) => a.ts - c.ts);
  const steps: Step[] = [];

  if (buys.length) {
    const amt = buys.reduce((n, s) => n + s.tokenAmount, 0);
    const first = buys[0];
    steps.push({
      at: hm(first.ts),
      title: "They buy.",
      upTo: buys[buys.length - 1].ts,
      text: (
        <>
          A wallet linked to {who} buys {fmtAmount(amt)} {sym}
          {i.avgEntryUsd ? <> at an average {fmtUsd(i.avgEntryUsd)}</> : null}, {fmtRel(T - first.ts).replace("+", "")} before the post.
        </>
      ),
      facts: [
        ["First buy", fmtRel(first.ts - T)],
        ["Buys before the post", buys.length],
        ["Wallet", short(first.wallet)],
      ],
    });
  } else {
    steps.push({
      at: "Before",
      title: "Before the post.",
      upTo: T - 60_000,
      text: <>We found no buy of {sym} from these wallets in the 30 days before the post.</>,
      facts: [["Held at the post", fmtAmount(i.positionAtCall)]],
    });
  }

  const source = r.call?.time_source === "x_snowflake" ? "the post ID" : r.call?.time_source === "telegram" ? "the Telegram post" : "the time entered";
  steps.push({
    at: hms(T),
    title: "They post.",
    upTo: T,
    text: (
      <>
        {r.call?.post_text ? <>&ldquo;{r.call.post_text.slice(0, 220)}&rdquo; </> : <>{who} calls {sym}. </>}
        The exact time comes from {source}.
      </>
    ),
    facts: [
      ["Posted", `${hms(T)} UTC`],
      ["Price at post", fmtUsd(b.receipt.callPriceUsd)],
      ["Their entry vs post", i.entryVsCallPct == null ? "no entry" : `${fmtPct(Math.abs(i.entryVsCallPct), false)} ${i.entryVsCallPct < 0 ? "below" : "above"}`],
    ],
  });

  if (sells.length) {
    const s = sells[0];
    steps.push({
      at: hm(s.ts),
      title: "They sell.",
      upTo: s.ts,
      text: <>{fmtAmount(s.tokenAmount)} {sym} goes out {fmtRel(s.ts - T).replace("+", "")} after the post.</>,
      facts: [
        ["Amount", `${fmtAmount(s.tokenAmount)} ${sym}`],
        ["Time after post", fmtRel(s.ts - T)],
        ["Price", fmtUsd(s.priceUsd)],
        ["Tx", <a key="tx" href={`https://solscan.io/tx/${s.signature}`} target="_blank" rel="noreferrer">{short(s.signature)}</a>],
      ],
    });
    const in24 = sells.filter((x) => x.ts <= T + DAY);
    if (in24.length > 1) {
      const last = in24[in24.length - 1];
      steps.push({
        at: hm(last.ts),
        title: "They keep selling.",
        upTo: last.ts,
        text: <>{fmtPct(i.soldPct.h24, false)} of the position they held at the post is gone within 24 hours, over {in24.length} sells.</>,
        facts: [
          ["Sells in 24h", in24.length],
          ["Last of them", fmtRel(last.ts - T)],
          ["Sold within 1h", fmtPct(i.soldPct.h1, false)],
        ],
      });
    }
  } else {
    steps.push({
      at: "+24h",
      title: "They hold.",
      upTo: T + DAY,
      text: <>No sell of {sym} from these wallets in the 24 hours after the post.</>,
      facts: [["Held at the post", fmtAmount(i.positionAtCall)]],
    });
  }

  steps.push({
    at: "Next day",
    title: "You check.",
    upTo: null,
    text:
      f.returnsPct.h24 == null ? (
        <>24 hours have not passed yet.</>
      ) : (
        <>A follower who bought on the call is {f.returnsPct.h24 < 0 ? "down" : "up"} {fmtPct(Math.abs(f.returnsPct.h24), false)} at 24 hours.</>
      ),
    facts: [
      ["Follower entry", f.entryAt ? `${fmtUsd(f.entryUsd)} at ${hm(f.entryAt)}` : "–"],
      ["After 1 hour", fmtPct(f.returnsPct.h1)],
      ["After 24 hours", fmtPct(f.returnsPct.h24)],
      ["After 7 days", fmtPct(f.returnsPct.d7)],
      ["Max drawdown", fmtPct(f.maxDrawdownPct)],
    ],
  });
  return steps;
}

async function Story({ params }: { params: PageProps<"/r/[id]/story">["params"] }) {
  const { id } = await params;
  const r = await getReceipt(id);
  if (!r) notFound();
  const b = r.body;
  const steps = buildSteps(r);
  const title = "What they said, then what they did.".split(" ");
  const date = new Date(b.calledAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <>
      <p className="mono" style={{ margin: 0, fontSize: 13, color: "var(--mute)" }}>
        Receipt · {r.call?.handle ? `@${r.call.handle}` : "caller"} · ${b.token.symbol} · {date}
      </p>
      <h1 className="display" style={{ margin: "10px 0 0", fontSize: "clamp(36px,5.6vw,64px)", lineHeight: 1.04, letterSpacing: "-0.03em", fontWeight: 700 }}>
        {title.map((w, k) => (
          <span key={k}>
            <span className="w"><span style={{ ["--d" as string]: `${0.08 + k * 0.06}s` }}>{w}</span></span>{" "}
          </span>
        ))}
      </h1>
      <p className="rise" style={{ ["--d" as string]: ".2s", margin: "14px 0 0", fontSize: 18, color: "var(--mute)", maxWidth: 640 }}>
        Scroll to replay the call, from their wallet&apos;s first move to where a follower ended up.
      </p>

      <ol style={{ listStyle: "none", padding: 0, margin: "48px 0 0", display: "grid", gap: 72 }}>
        {steps.map((s, k) => (
          <li key={k} className="reveal" style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "center" }}>
            <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="mono" style={{ fontSize: 13, color: "var(--mute)" }}>{k + 1} / {steps.length} · {s.at}</div>
              <h2 className="display" style={{ margin: 0, fontSize: 34, fontWeight: 700 }}>{s.title}</h2>
              <p style={{ margin: 0, fontSize: 18 }}>{s.text}</p>
              <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 16px", margin: "8px 0 0", fontSize: 15 }}>
                {s.facts.map(([label, v]) => (
                  <div key={label} style={{ display: "contents" }}>
                    <dt style={{ color: "var(--mute)" }}>{label}</dt>
                    <dd className="mono" style={{ margin: 0, fontWeight: 600 }}>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="card" style={{ flex: "1.4 1 460px", padding: 16 }}>
              <div style={{ fontSize: 13, color: "var(--mute)" }}>${b.token.symbol} · {b.pool?.name}</div>
              <ReceiptChart chart={b.chart} swaps={b.swaps} calledAt={b.calledAt} upTo={s.upTo ?? undefined} label={`Price up to step ${k + 1}`} />
            </div>
          </li>
        ))}
      </ol>

      <section aria-label="Summary" className="reveal" style={{ marginTop: 88, padding: 32, borderRadius: 14, background: "var(--inv)", color: "var(--inv-ink)" }}>
        <p className="display" style={{ margin: 0, fontSize: "clamp(28px,4vw,46px)", lineHeight: 1.12, fontWeight: 700 }}>{b.receipt.verdict}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
          <Link href={`/r/${r.id}`} className="btn-ghost lift">See the full receipt <span className="ar" aria-hidden="true">→</span></Link>
          <a href={`/api/og?id=${r.id}`} target="_blank" rel="noreferrer" className="btn-ghost lift">Share the card <span className="ar" aria-hidden="true">→</span></a>
        </div>
        <p style={{ margin: "18px 0 0", fontSize: 13, opacity: 0.75 }}>Data by CoinGecko · wallet history by Helius</p>
      </section>
    </>
  );
}
