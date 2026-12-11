"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Featured } from "@/data/featured";
import { receiptFlags, shareText } from "@/lib/flags";
import { fmtPct } from "@/lib/format";

// Home page: the paste box, then one real stored receipt set like a newspaper graphic.
// The post is the headline quote, the wallet's facts sit under it, and a full-width
// price chart replays from 35 minutes before the post to 24 hours after. Each swap and
// annotation lands at the minute it happened; when the caller sells, the quote is struck.

const M0 = -35;
const M1 = 1440;
const DELAY_MS = 500;
const PLAY_MS = 6000;

// Square-root time axis: the minutes around the post get room, the long tail compresses.
const sq = (m: number) => Math.sign(m) * Math.sqrt(Math.abs(m));
const frac = (m: number) => (sq(m) - sq(M0)) / (sq(M1) - sq(M0));
const unfrac = (f: number) => {
  const v = f * (sq(M1) - sq(M0)) + sq(M0);
  return Math.sign(v) * v * v;
};
const ease = (p: number) => 1 - (1 - p) ** 2.2;

function clockLabel(m: number) {
  const a = Math.round(Math.abs(m));
  if (a < 60) return `${a} min ${m < 0 ? "before" : "after"} the post`;
  const h = Math.floor(a / 60);
  return `${h} hour${h > 1 ? "s" : ""}${a % 60 ? ` ${a % 60} min` : ""} after the post`;
}

const priceAtOf = (chart: [number, number][]) => (m: number) => {
  let v = chart[0][1];
  for (const c of chart) { if (c[0] <= m) v = c[1]; else break; }
  return v;
};

export function HomeHero({ featured, form }: { featured: Featured[]; form?: React.ReactNode }) {
  const [idx, setIdx] = useState(0);
  const [run, setRun] = useState(0);
  const f = featured[idx];
  return (
    <>
      {form ? (
        <section className="rx-ask" aria-labelledby="ask-h">
          <h1 id="ask-h" className="display rx-h1">Paste a call. See what their wallet did.</h1>
          <div className="rx-form">{form}</div>
        </section>
      ) : (
        <h2 className="display rx-h2">More receipts. Pick one.</h2>
      )}

      <section className="rx" aria-label={`Receipt: @${f.handle} called $${f.symbol}`}>
        <div className="rx-bar">
          <div className="rx-tabs" role="tablist" aria-label="Real receipts">
            {featured.map((x, i) => (
              <button key={x.id} type="button" role="tab" aria-selected={i === idx} className="rx-tab" onClick={() => { setIdx(i); setRun((r) => r + 1); }}>
                @{x.handle} <b>${x.symbol}</b>
              </button>
            ))}
          </div>
          <Actions f={f} onReplay={() => setRun((r) => r + 1)} />
        </div>
        <Receipt key={`${f.id}:${run}`} f={f} />
        <div className="rx-acts-m"><Actions f={f} onReplay={() => setRun((r) => r + 1)} /></div>
      </section>
    </>
  );
}

function Actions({ f, onReplay }: { f: Featured; onReplay: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = shareText(f.handle, f.symbol, receiptFlags(f));
  const link = () => new URL(`/r/${f.id}`, location.origin).toString();
  return (
    <div className="rx-acts">
      <button type="button" className="rx-act" onClick={onReplay}>Replay</button>
      <button
        type="button"
        className="rx-act"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(`${text} ${link()}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch { /* clipboard blocked */ }
        }}
      >
        <span role="status">{copied ? "Copied" : "Copy receipt"}</span>
      </button>
      <button type="button" className="rx-act" onClick={() => window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link())}`, "_blank", "noopener,noreferrer")}>
        Post on X
      </button>
      <Link href={`/r/${f.id}`} className="rx-act strong">Full receipt <span className="ar" aria-hidden="true">→</span></Link>
    </div>
  );
}

function Receipt({ f }: { f: Featured }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now() - (reduce ? DELAY_MS + PLAY_MS : 0);
    let raf = 0;
    const tick = (now: number) => {
      const e = now - t0;
      setT(e);
      if (e < DELAY_MS + PLAY_MS + 100) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const p = ease(Math.min(1, Math.max(0, (t - DELAY_MS) / PLAY_MS)));
  const done = p >= 1;
  const minute = done ? M1 : unfrac(p);

  const i = f.insider;
  const priceAt = priceAtOf(f.chart);
  const entry = priceAt(1);
  const live = minute >= 1 ? (priceAt(minute) / entry - 1) * 100 : null;
  const big = done ? f.follower.returnsPct.h24 : live;

  const buyAt = i.boughtBefore && i.hoursBeforeCall != null ? -i.hoursBeforeCall * 60 : null;
  const sellAt = i.firstSellAfterCallMin;
  const struck = sellAt != null && minute >= sellAt;
  const flags = receiptFlags(f);
  const did = flags.filter((x) => x.tone === "hot");
  const when = new Date(f.calledAt);
  const date = when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const hhmm = when.toISOString().slice(11, 16);

  return (
    <div className="rx-body">
      <div className="rx-text">
        <figure className="rx-said">
          <blockquote className="display">
            <span className={`rx-q${struck ? " struck" : ""}`}>“{f.postText.replace(/\s*\n+\s*/g, " ").replace(/(?:solana:)?([1-9A-HJ-NP-Za-km-z]{4})[1-9A-HJ-NP-Za-km-z]{24,36}([1-9A-HJ-NP-Za-km-z]{4})/g, "$1…$2")}”</span>
          </blockquote>
          <figcaption>
            <Link href={`/scorecards/${f.handle}`}>@{f.handle}</Link>
            {f.name && f.name.toLowerCase() !== f.handle ? ` (${f.name})` : ""} on X, {date} at {hhmm} UTC. <a href={f.postUrl} target="_blank" rel="noreferrer">Open the post</a>
          </figcaption>
        </figure>
        <p className="rx-did display">
          {f.wallets === 0 ? (
            <span className="in">No wallet on file for @{f.handle} yet, so this receipt shows what followers got.</span>
          ) : did.length ? (
            did.map((x) => (
              <span key={x.text} className={minute >= x.at || done ? "in" : ""}>{x.text}. </span>
            ))
          ) : (
            <span className="in">{flags[0]?.text}.</span>
          )}
        </p>
      </div>
      <div className="rx-fig">
        <div className={`rx-big display${big != null && big < 0 ? " neg" : big != null && big > 0 ? " pos" : ""}`}>{big == null ? "0%" : fmtPct(big)}</div>
        <p className="rx-big-l">
          {done ? "A follower who bought on the post, 24 hours later." : minute >= 1 ? `A follower who bought on the post, ${clockLabel(minute)}.` : "A follower who buys on the post starts here."}
        </p>
        <p className="rx-big-s">
          {f.follower.returnsPct.h1 != null && <>After 1 hour {fmtPct(f.follower.returnsPct.h1)}. </>}
          {f.follower.maxDrawdownPct != null && <>Worst point {fmtPct(f.follower.maxDrawdownPct)}.</>}
        </p>
      </div>
      <Chart f={f} p={p} done={done} buyAt={buyAt} sellAt={sellAt} entry={entry} />
      <p className="rx-src">
        Price from CoinGecko minute candles, as change from what a follower paid one minute after the post. Shaded: the follower&apos;s gain or loss.{" "}
        {f.wallets ? `${i.swapsUsed} swaps from the caller's sourced wallet, via Helius.` : "No caller wallet on file yet."}{" "}
        Receipt <a href={`/api/receipt/${f.id}`} target="_blank" rel="noreferrer" className="mono" title={`sha256 ${f.sha256}`}>{f.sha256.slice(0, 8)}</a> is hashed, so anyone can check it wasn&apos;t edited.
      </p>
    </div>
  );
}

function Chart({ f, p, done, buyAt, sellAt, entry }: { f: Featured; p: number; done: boolean; buyAt: number | null; sellAt: number | null; entry: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = W > 0 && W < 600;
  const H = narrow ? 240 : 260;
  const top = narrow ? 52 : 34;
  const bot = 30;
  const right = narrow ? 44 : 52;
  const iw = Math.max(1, W - right);
  const ih = H - top - bot;

  // y: change from the price at the post, on round gridlines.
  const rel = (v: number) => v / entry - 1; // change from what a follower paid
  const vals = f.chart.map((c) => rel(c[1]));
  const lo = Math.min(-0.1, ...vals);
  const hi = Math.max(0.1, ...vals);
  const step = hi - lo > 1.2 ? 0.5 : 0.25;
  const y0 = Math.max(-1, Math.floor(lo / step) * step);
  const y1 = Math.ceil(hi / step) * step;
  const X = (m: number) => frac(m) * iw;
  const Y = (v: number) => top + (1 - (v - y0) / (y1 - y0)) * ih;
  const grid: number[] = [];
  for (let v = y0; v <= y1 + 1e-9; v += step) grid.push(Math.round(v * 100) / 100);

  const line = useMemo(() => (W ? "M" + f.chart.map(([m, v]) => `${X(m).toFixed(1)},${Y(rel(v)).toFixed(1)}`).join("L") : ""), [f, W]); // eslint-disable-line react-hooks/exhaustive-deps
  const after = f.chart.filter((c) => c[0] >= 1);
  const yEntry = Y(0);
  const band = after.length
    ? `M${X(after[0][0]).toFixed(1)},${yEntry.toFixed(1)}L` + after.map(([m, v]) => `${X(m).toFixed(1)},${Y(rel(v)).toFixed(1)}`).join("L") + `L${X(after[after.length - 1][0]).toFixed(1)},${yEntry.toFixed(1)}Z`
    : "";
  const head = p * iw;
  const headM = done ? M1 : unfrac(p);
  const priceAt = priceAtOf(f.chart);
  const x0 = X(0);
  const id = f.id.slice(0, 8);
  const pct = (v: number) => (v === 0 ? "0%" : `${v > 0 ? "+" : "−"}${Math.round(Math.abs(v) * 100)}%`);

  const notes: { at: number; x: number; y: number; text: string; tone: "said" | "did" }[] = [];
  if (buyAt != null) notes.push({ at: buyAt, x: X(buyAt), y: Y(rel(priceAt(buyAt))), text: narrow ? `Bought ${Math.round(-buyAt)} min before` : `Bought ${Math.round(-buyAt)} min before the post`, tone: "said" });
  if (sellAt != null) notes.push({ at: sellAt, x: X(sellAt), y: Y(rel(priceAt(sellAt))), text: narrow ? `Sold ${Math.round(f.insider.soldPct.h1)}% in 1h` : `Sold ${Math.round(f.insider.soldPct.h1)}% within the hour`, tone: "did" });

  const last = f.chart[f.chart.length - 1];
  const ticks: [number, string][] = narrow
    ? [[0, "Post"], [60, "1h"], [360, "6h"], [1440, "24h"]]
    : [[0, `Post ${new Date(f.calledAt).toISOString().slice(11, 16)} UTC`], [60, "1 hour"], [360, "6 hours"], [1440, "24 hours"]];

  return (
    <div className="rx-chart" ref={box} style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={`$${f.symbol} price from 35 minutes before the post to 24 hours after, as change from a follower's entry one minute after the post, with the caller's buys and sells`}>
          <defs>
            <clipPath id={`play-${id}`}><rect x="-2" y="0" width={head + 2} height={H} /></clipPath>
            <clipPath id={`up-${id}`}><rect x="0" y="0" width={iw} height={Math.max(0, yEntry)} /></clipPath>
            <clipPath id={`dn-${id}`}><rect x="0" y={yEntry} width={iw} height={H} /></clipPath>
          </defs>
          {buyAt != null && <rect x="0" y={top} width={x0} height={ih} className="rx-before" />}
          {grid.map((v) => (
            <g key={v}>
              <line x1="0" x2={iw} y1={Y(v)} y2={Y(v)} className={v === 0 ? "rx-zero" : "rx-grid"} />
              <text x={iw + 8} y={Y(v) + 4} className="rx-yl">{pct(v)}</text>
            </g>
          ))}
          <g clipPath={`url(#play-${id})`}>
            <path d={band} className="rx-gain" clipPath={`url(#up-${id})`} />
            <path d={band} className="rx-loss" clipPath={`url(#dn-${id})`} />
          </g>
          <path d={line} className="rx-ghost" />
          <path d={line} className="rx-line" clipPath={`url(#play-${id})`} />
          <line x1={x0} x2={x0} y1={top - 4} y2={top + ih} className="rx-post" />
          {f.swaps.map(([side, m], k) => {
            const on = headM >= m;
            return <circle key={k} cx={X(m)} cy={Y(rel(priceAt(m)))} r={side === "buy" ? 4.5 : 5.5} className={`${side === "buy" ? "rx-buy" : "rx-sell"}${on ? " on" : ""}`} />;
          })}
          {notes.map((n, k) => {
            const ty = narrow ? 15 + k * 19 : 15;
            return (
              <g key={n.text} className={`rx-note ${n.tone}${headM >= n.at ? " on" : ""}`}>
                <line x1={n.x} x2={n.x} y1={ty + 7} y2={n.y - 9} />
                <text x={n.x - 3} y={ty}>{n.text}</text>
              </g>
            );
          })}
          {done && <circle cx={X(last[0])} cy={Y(rel(last[1]))} r="5" className="rx-end" />}
          {!done && <line x1={head} x2={head} y1={top} y2={top + ih} className="rx-head" />}
          {ticks.map(([m, l]) => (
            <text key={l} x={X(m)} y={H - 8} className={`rx-xl${m === 0 ? " post" : ""}`} textAnchor={m === 1440 ? "end" : m < 0 ? "start" : "middle"}>{l}</text>
          ))}
        </svg>
      )}
    </div>
  );
}
