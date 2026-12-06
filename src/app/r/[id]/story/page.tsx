import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getReceipt, type StoredReceipt } from "@/lib/db";
import { fmtAmount, fmtPct, fmtRel, fmtUsd, short } from "@/lib/format";
import { ReceiptChart } from "@/components/receipt-chart";
import { Words } from "@/components/odo";
import { initials } from "@/lib/stats-format";
import { CgCredit } from "@/components/cg-credit";

// Receipt story (ReceiptStory.dc.html): the stored receipt replayed step by step as
// you scroll. Text rises in, and the picture for each step slides in from alternating
// sides. Each chart only shows what had happened by then.
export default function StoryPage({ params }: PageProps<"/r/[id]/story">) {
  return (
    <main className="story-main">
      <Suspense fallback={<p style={{ color: "var(--mute)", maxWidth: 1160, margin: "0 auto", padding: "88px max(5vw,16px)" }}>Loading the story…</p>}>
        <Story params={params} />
      </Suspense>
    </main>
  );
}

const hm = (t: number) => new Date(t).toISOString().slice(11, 16);
const hms = (t: number) => new Date(t).toISOString().slice(11, 19);
const DAY = 86_400_000;
const mono = "var(--font-mono-jb), monospace";

type Visual =
  | { kind: "chart"; upTo: number | null; strike?: string; big?: { v: string; note: string } }
  | { kind: "post" };
type Step = { at: string; color: string; title: string; text: React.ReactNode; facts: [string, React.ReactNode][]; bar?: { label: string; v: number }; visual: Visual };

function buildSteps(r: StoredReceipt): Step[] {
  const b = r.body;
  const T = b.calledAt;
  const i = b.receipt.insider;
  const f = b.receipt.follower;
  const sym = `$${b.token.symbol}`;
  const who = r.call?.handle ? `@${r.call.handle}` : "the caller";
  const quote = r.call?.post_text?.trim() || null;
  const buys = b.swaps.filter((s) => s.side === "buy" && s.ts < T).sort((a, c) => a.ts - c.ts);
  const sells = b.swaps.filter((s) => s.side === "sell" && s.ts >= T).sort((a, c) => a.ts - c.ts);
  const steps: Step[] = [];

  if (buys.length) {
    const amt = buys.reduce((n, s) => n + s.tokenAmount, 0);
    const first = buys[0];
    steps.push({
      at: hm(first.ts), color: "var(--said)", title: "They buy.",
      text: <>A wallet linked to {who} buys {fmtAmount(amt)} {sym}{i.avgEntryUsd ? <> at {fmtUsd(i.avgEntryUsd)}</> : null}, {fmtRel(T - first.ts).replace("+", "")} before the post.</>,
      facts: [],
      visual: { kind: "chart", upTo: buys[buys.length - 1].ts + 60_000 },
    });
  } else {
    steps.push({
      at: "Before", color: "var(--mute)", title: "Before the post.",
      text: <>We found no buy of {sym} from these wallets in the 30 days before the post.</>,
      facts: [["Held at the post", fmtAmount(i.positionAtCall)]],
      visual: { kind: "chart", upTo: T - 60_000 },
    });
  }

  const source = r.call?.time_source === "x_snowflake" ? "the post ID" : r.call?.time_source === "telegram" ? "the Telegram post" : "the time entered";
  const postUrl = r.call?.post_url?.startsWith("http") ? r.call.post_url : null;
  const postId = r.call?.time_source === "x_snowflake" ? postUrl?.match(/status\/(\d+)/)?.[1] ?? null : null;
  const readFrom = postId ? `post ID ${postId}` : r.call?.time_source === "telegram" ? "Telegram post" : "time as entered";
  steps.push({
    at: hms(T), color: "var(--ink)", title: "They post.",
    text: <>{quote ? <>&ldquo;{quote.slice(0, 160)}&rdquo; </> : <>{who} calls {sym}. </>}The exact time comes from {source}.</>,
    facts: [
      ["Posted", `${hms(T)} UTC`],
      ["Read from", postUrl ? <a key="src" href={postUrl} target="_blank" rel="noreferrer">{readFrom}</a> : readFrom],
      ["Price at post", fmtUsd(b.receipt.callPriceUsd)],
      ["Their entry vs post", i.entryVsCallPct == null ? "no entry" : `${fmtPct(Math.abs(i.entryVsCallPct), false)} ${i.entryVsCallPct < 0 ? "below" : "above"}`],
    ],
    visual: { kind: "post" },
  });

  if (sells.length) {
    const s = sells[0];
    steps.push({
      at: hm(s.ts), color: "var(--did)", title: "They sell.",
      text: <>{fmtAmount(s.tokenAmount)} {sym} goes out {fmtRel(s.ts - T).replace("+", "")} after the post.</>,
      facts: [
        ["Side", "Sell"], ["Amount", `${fmtAmount(s.tokenAmount)} ${sym}`], ["Time after post", fmtRel(s.ts - T)], ["Price", fmtUsd(s.priceUsd)],
        ["Tx", <a key="tx" href={`https://solscan.io/tx/${s.signature}`} target="_blank" rel="noreferrer">{short(s.signature)} on Solscan</a>],
      ],
      visual: { kind: "chart", upTo: s.ts + 60_000 },
    });
    const in24 = sells.filter((x) => x.ts <= T + DAY);
    if (in24.length > 1) {
      const last = in24[in24.length - 1];
      steps.push({
        at: hm(last.ts), color: "var(--did)", title: "They sell again.",
        // A share of the position only means something if they held some at the post.
        text: i.positionAtCall > 0
          ? <>{fmtPct(i.soldPct.h24, false)} of the position is gone {fmtRel(last.ts - T).replace("+", "")} after {quote ? <>&ldquo;{quote.slice(0, 60)}{quote.length > 60 ? "…" : ""}&rdquo;</> : "the post"}.</>
          : <>{fmtAmount(in24.reduce((n, x) => n + x.tokenAmount, 0))} {sym} has gone out in {in24.length} sells by {fmtRel(last.ts - T).replace("+", "")} after {quote ? <>&ldquo;{quote.slice(0, 60)}{quote.length > 60 ? "…" : ""}&rdquo;</> : "the post"}.</>,
        facts: [["Side", "Sell"], ["Amount", `${fmtAmount(last.tokenAmount)} ${sym}`], ["Time after post", fmtRel(last.ts - T)], ["Wallet", short(last.wallet)]],
        bar: i.positionAtCall > 0 ? { label: "Position sold since the post", v: Math.min(100, i.soldPct.h24) } : undefined,
        visual: { kind: "chart", upTo: last.ts + 60_000, strike: quote ? `“${quote.slice(0, 48)}${quote.length > 48 ? "…" : ""}”` : undefined },
      });
    }
  } else {
    steps.push({
      at: "+24h", color: "var(--said)", title: "They hold.",
      text: <>No sell of {sym} from these wallets in the 24 hours after the post.</>,
      facts: [["Held at the post", fmtAmount(i.positionAtCall)]],
      visual: { kind: "chart", upTo: T + DAY },
    });
  }

  const h24 = f.returnsPct.h24;
  const shown = h24 ?? f.returnsPct.now;
  steps.push({
    at: h24 == null ? "Now" : "Next day", color: shown != null && shown < 0 ? "var(--did)" : "var(--said)", title: "You check.",
    text: h24 == null
      ? <>24 hours haven&apos;t passed yet. A follower who bought on the call is {shown == null ? "flat" : `${shown < 0 ? "down" : "up"} ${fmtPct(Math.abs(shown), false)}`} so far.</>
      : <>A follower who bought on the call{f.entryAt ? ` at ${hm(f.entryAt)}` : ""} is {h24 < 0 ? "down" : "up"} {fmtPct(Math.abs(h24), false)} at 24 hours.</>,
    facts: [
      ["Follower entry", f.entryAt ? `${fmtUsd(f.entryUsd)} at ${hm(f.entryAt)}` : "–"],
      ["After 1 hour", f.returnsPct.h1 == null ? "pending" : fmtPct(f.returnsPct.h1)],
      ["After 24 hours", h24 == null ? "pending" : fmtPct(h24)],
      ["After 7 days", f.returnsPct.d7 == null ? "pending" : fmtPct(f.returnsPct.d7)],
      ["Max drawdown", fmtPct(f.maxDrawdownPct)],
    ],
    visual: { kind: "chart", upTo: null, big: shown == null ? undefined : { v: fmtPct(shown), note: h24 == null ? "follower so far" : "follower at 24h" } },
  });
  return steps;
}

async function Story({ params }: { params: PageProps<"/r/[id]/story">["params"] }) {
  const { id } = await params;
  const r = await getReceipt(id);
  if (!r) notFound();
  const b = r.body;
  const steps = buildSteps(r);
  const date = new Date(b.calledAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const handle = r.call?.handle ?? null;
  const ending = b.receipt.verdict.replace(/ · /g, ". ") + ".";
  const card: React.CSSProperties = { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 20, padding: 22, boxShadow: "0 28px 70px rgba(0,0,0,.12)", position: "relative", overflow: "hidden" };

  return (
    <>
      <section style={{ maxWidth: 1160, margin: "0 auto", padding: "88px max(5vw,16px) 40px" }}>
        <div className="rise mono" style={{ ["--d" as string]: ".05s", fontWeight: 600, fontSize: 14, color: "var(--mute)" }}>
          Receipt · {handle ? `@${handle}` : "caller"} · ${b.token.symbol} · {date}
        </div>
        <h1 className="display" style={{ margin: "14px 0 0", fontSize: "clamp(44px,7vw,92px)", lineHeight: 1, letterSpacing: "-0.035em", fontWeight: 700, maxWidth: 1000 }}>
          <Words text="What they said, then what they did." start={0.12} step={0.07} />
        </h1>
        <p className="rise" style={{ ["--d" as string]: ".7s", margin: "22px 0 0", fontSize: 19, color: "var(--mute)", maxWidth: 560 }}>
          Scroll to replay the call minute by minute, from their wallet&apos;s first {b.swaps.some((x) => x.side === "buy" && x.ts < b.calledAt) ? "buy" : "move"} to where a follower ended up.
        </p>
      </section>

      <section aria-label="The call, step by step" style={{ maxWidth: 1160, margin: "0 auto", padding: "0 max(5vw,16px)" }}>
        {steps.map((s, k) => {
          const flip = k % 2 === 1;
          return (
            <div key={k} style={{ display: "flex", flexWrap: "wrap", gap: 56, alignItems: "center", padding: "64px 0", flexDirection: flip ? "row-reverse" : "row" }}>
              <div className="step" style={{ flex: "1 1 min(320px, 100%)", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ font: `13px ${mono}`, color: "var(--mute)" }}>{k + 1} / {steps.length}</div>
                <div style={{ font: `600 15px ${mono}`, color: s.color }}>{s.at}</div>
                <h2 className="display" style={{ margin: 0, fontSize: 44, lineHeight: 1.05, fontWeight: 700, letterSpacing: "-0.02em" }}>{s.title}</h2>
                <p style={{ margin: 0, fontSize: 18, color: "var(--mute)", maxWidth: 420 }}>{s.text}</p>
                {(s.facts.length > 0 || s.bar) && <div className="lift" style={{ marginTop: 14, maxWidth: 440, background: "var(--page)", border: "1px solid var(--line)", borderRadius: 14, padding: "6px 16px 10px", fontSize: 14 }}>
                  {s.facts.map(([label, v]) => (
                    <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "7px 0", borderTop: "1px solid var(--line)" }}>
                      <span style={{ color: "var(--mute)" }}>{label}</span>
                      <span style={{ font: `13px ${mono}`, color: "var(--ink)", textAlign: "right" }}>{v}</span>
                    </div>
                  ))}
                  {s.bar && (
                    <div style={{ padding: "10px 0 2px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--mute)" }}><span>{s.bar.label}</span><span style={{ font: `13px ${mono}`, color: "var(--did)" }}>{fmtPct(s.bar.v, false)}</span></div>
                      <div style={{ height: 8, background: "var(--line)", borderRadius: 4, marginTop: 6, overflow: "hidden" }}><div style={{ width: `${s.bar.v}%`, height: "100%", background: "var(--did)" }} /></div>
                    </div>
                  )}
                </div>}
              </div>
              <div className={flip ? "from-l" : "from-r"} style={{ flex: "1.5 1 min(460px, 100%)", minWidth: 0 }}>
                {s.visual.kind === "post" ? (
                  <div style={{ ...card, padding: 28 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div aria-hidden="true" className="display" style={{ width: 48, height: 48, borderRadius: "50%", background: "#2B4BFF", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 18 }}>{initials(handle ?? b.token.symbol)}</div>
                      <div>
                        <div style={{ fontWeight: 600 }}>{handle ? `@${handle}` : "Caller"}</div>
                        <div style={{ fontSize: 14, color: "var(--mute)" }}>{r.call?.platform === "telegram" ? "Telegram" : "X"} · {date}</div>
                      </div>
                    </div>
                    <p className="display" style={{ margin: "18px 0 0", fontWeight: 500, fontSize: 30, lineHeight: 1.25, letterSpacing: "-0.01em", overflowWrap: "anywhere" }}>
                      {r.call?.post_text ? <>&ldquo;{r.call.post_text.slice(0, 200)}&rdquo;</> : <>Calls ${b.token.symbol}.</>}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 22 }}>
                      <span style={{ padding: "8px 12px", borderRadius: 999, background: "var(--inv)", color: "var(--inv-ink)", font: `13px ${mono}` }}>{hms(b.calledAt)} UTC</span>
                      <span style={{ padding: "8px 12px", borderRadius: 999, border: "1px solid var(--line)", font: `13px ${mono}`, color: "var(--mute)" }}>price {fmtUsd(b.receipt.callPriceUsd)}</span>
                    </div>
                  </div>
                ) : (
                  <div style={card}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 12, font: `13px ${mono}`, color: "var(--mute)" }}><span>${b.token.symbol} · {b.pool?.name}</span><span>{s.at}</span></div>
                    {s.visual.strike && (
                      <p className="display" style={{ margin: "0 0 14px", fontWeight: 500, fontSize: 20, lineHeight: 1.3 }}>
                        <span style={{ position: "relative", whiteSpace: "nowrap" }}>{s.visual.strike}<span className="strike" aria-hidden="true" style={{ position: "absolute", left: -4, right: -4, top: "52%", height: 4, borderRadius: 2, background: "var(--did)", transform: "rotate(-2deg)" }} /></span>
                      </p>
                    )}
                    {s.visual.big && (
                      <div style={{ position: "absolute", right: 28, top: 70, textAlign: "right", zIndex: 1 }}>
                        <div className="display" style={{ fontWeight: 700, fontSize: 96, lineHeight: 0.9, letterSpacing: "-0.04em", color: s.visual.big.v.startsWith("−") ? "var(--did)" : "var(--said)" }}>{s.visual.big.v}</div>
                        <div style={{ fontSize: 14, color: "var(--mute)" }}>{s.visual.big.note}</div>
                      </div>
                    )}
                    <div style={{ opacity: s.visual.big ? 0.55 : 1 }}>
                      <ReceiptChart chart={b.chart} swaps={b.swaps} calledAt={b.calledAt} upTo={s.visual.upTo ?? undefined} label={`Price up to step ${k + 1}`} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, color: "var(--mute)" }}><span>Wallet history by Helius</span><CgCredit /></div>
      </section>

      <section style={{ maxWidth: 1160, margin: "0 auto", padding: "120px max(5vw,16px)" }}>
        <p className="display" style={{ margin: 0, fontWeight: 700, fontSize: "clamp(32px,5vw,60px)", lineHeight: 1.1, letterSpacing: "-0.02em", maxWidth: 1000 }}>
          {ending.split(" ").map((w, i) => <span key={i}><span className="scrub" style={{ ["--i" as string]: i }}>{w}</span> </span>)}
        </p>
        <div className="reveal" style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 40 }}>
          <Link href={`/r/${r.id}`} className="cta lift" style={{ minHeight: 56, padding: "0 24px", borderRadius: 12, fontSize: 18 }}>See the full receipt <span className="ar" aria-hidden="true">→</span></Link>
          <a href={`/api/og?id=${r.id}`} target="_blank" rel="noreferrer" className="btn-line" style={{ minHeight: 56, padding: "0 24px", borderRadius: 12, background: "transparent", fontSize: 16 }}>Share the card <span className="ar" aria-hidden="true">→</span></a>
        </div>
      </section>
    </>
  );
}
