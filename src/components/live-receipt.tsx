"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Featured } from "@/data/featured";
import { receiptFlags, receiptStamp, shareText, type Flag } from "@/lib/flags";
import { fmtPct } from "@/lib/format";
import { initials } from "@/lib/stats-format";

// Home page hero: a real stored receipt that replays itself. A playhead runs along the
// price from 35 minutes before the post to 24 hours after; each wallet swap and each
// flag appears at the minute it happened, and a follower's P&L ticks along with it.

const W = 560;
const H = 118;
const M0 = -35;
const M1 = 1440;
const SCAN_MS = 1100;
const PLAY_MS = 5200;

// Square-root time axis: the minutes around the post get room, the long tail compresses.
const s = (m: number) => Math.sign(m) * Math.sqrt(Math.abs(m));
const xOf = (m: number) => ((s(m) - s(M0)) / (s(M1) - s(M0))) * W;
const mOf = (x: number) => {
  const v = (x / W) * (s(M1) - s(M0)) + s(M0);
  return Math.sign(v) * v * v;
};

function clock(m: number) {
  const a = Math.abs(Math.round(m));
  const sign = m < 0 ? "−" : "+";
  if (a < 60) return `T${sign}${a}m`;
  const h = Math.floor(a / 60);
  return `T${sign}${h}h${a % 60 ? ` ${String(a % 60).padStart(2, "0")}m` : ""}`;
}

export function HomeHero({ featured, intro, form }: { featured: Featured[]; intro: React.ReactNode; form: React.ReactNode }) {
  const [idx, setIdx] = useState(0);
  const [run, setRun] = useState(0);
  const pick = (i: number) => { setIdx(i); setRun((r) => r + 1); };
  return (
    <div className="hero">
      <div aria-hidden="true" className="hero-bg" />
      <div className="hero-grid">
        <div className="h-intro">{intro}</div>
        <div className="h-form">
          {form}
          <div className="rise" style={{ ["--d" as string]: ".45s", marginTop: 16, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={{ fontSize: 14, color: "var(--mute)", marginRight: 2 }}>Try a real one:</span>
            {featured.map((f, i) => (
              <button key={f.id} type="button" className={`chip${i === idx ? " on" : ""}`} aria-pressed={i === idx} onClick={() => pick(i)}>
                @{f.handle} <b>${f.symbol}</b> <span className="mono chip-r">{fmtPct(f.follower.returnsPct.h24)}</span>
              </button>
            ))}
          </div>
          <ul className="rise trust" style={{ ["--d" as string]: ".55s" }}>
            <li>Real onchain swaps</li>
            <li>Every receipt hashed, anchorable on Solana</li>
            <li>Data by CoinGecko</li>
          </ul>
        </div>
        <div className="h-card"><LiveReceipt key={`${featured[idx].id}:${run}`} f={featured[idx]} onReplay={() => setRun((r) => r + 1)} /></div>
      </div>
    </div>
  );
}

function LiveReceipt({ f, onReplay }: { f: Featured; onReplay: () => void }) {
  const flags = useMemo(() => receiptFlags(f), [f]);
  const stamp = useMemo(() => receiptStamp(f), [f]);
  const [t, setT] = useState(0); // ms since start
  const raf = useRef(0);

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now() - (reduce ? SCAN_MS + PLAY_MS + 1000 : 0);
    const tick = (now: number) => {
      const e = now - t0;
      setT(e);
      if (e < SCAN_MS + PLAY_MS + 900) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, []);

  const scanning = t < SCAN_MS;
  const p = Math.min(1, Math.max(0, (t - SCAN_MS) / PLAY_MS));
  const done = p >= 1;
  const head = p * W;
  const minute = mOf(head);

  // Price line in chart coordinates; y is price relative to the price at the post.
  const max = Math.max(1.2, ...f.chart.map((c) => c[1])) * 1.08;
  const yOf = (v: number) => H - 6 - (v / max) * (H - 18);
  const path = useMemo(() => "M" + f.chart.map(([m, v]) => `${xOf(m).toFixed(1)},${yOf(v).toFixed(1)}`).join(" L"), [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const area = `${path} L${xOf(f.chart[f.chart.length - 1][0]).toFixed(1)},${H} L${xOf(f.chart[0][0]).toFixed(1)},${H} Z`;
  const priceAt = (m: number) => {
    let v = f.chart[0][1];
    for (const c of f.chart) { if (c[0] <= m) v = c[1]; else break; }
    return v;
  };

  // Follower bought at the first minute after the post. Live P&L from the chart,
  // then the stored 24h number once the replay ends.
  const entry = priceAt(1);
  const liveFollower = minute >= 1 ? (priceAt(minute) / entry - 1) * 100 : null;
  const follower = done ? f.follower.returnsPct.h24 : liveFollower;

  const shown = (fl: Flag) => !scanning && (done || minute >= fl.at);
  const x0 = xOf(0);
  const when = new Date(f.calledAt);
  const hhmm = when.toISOString().slice(11, 16);
  const date = when.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  const [copied, setCopied] = useState(false);
  const share = shareText(f.handle, f.symbol, flags);
  const link = () => new URL(`/r/${f.id}`, location.origin).toString();
  const onShare = () => {
    const u = `https://x.com/intent/post?text=${encodeURIComponent(share)}&url=${encodeURIComponent(link())}`;
    window.open(u, "_blank", "noopener,noreferrer");
  };
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${share} ${link()}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked */ }
  };
  const restart = useCallback(() => onReplay(), [onReplay]);

  const fcol = follower == null ? "#BDBDBD" : follower < 0 ? "var(--did-on-ink)" : "var(--said-on-ink)";

  return (
    <article className="live-card pop" style={{ ["--d" as string]: ".2s" }} aria-label={`Receipt: @${f.handle} called $${f.symbol}`}>
      <div className="lc-top mono">
        <span>Receipt {f.id.slice(0, 8)}</span>
        <span>${f.symbol} · X · {date} {hhmm} UTC</span>
      </div>

      <div className="lc-who">
        <div aria-hidden="true" className="lc-av display">{initials(f.name ?? f.handle)}</div>
        <div style={{ minWidth: 0 }}>
          <Link href={`/scorecards/${f.handle}`} className="lc-handle">@{f.handle}</Link>
          <div className="lc-sub">{f.name && f.name.toLowerCase() !== f.handle ? `${f.name} · ` : ""}{f.wallets ? `${f.wallets} sourced wallet${f.wallets > 1 ? "s" : ""}` : "no wallet on file yet"}</div>
        </div>
        {stamp && <div className={`lc-stamp display${done ? " on" : ""}`} aria-hidden={!done}>{stamp}</div>}
      </div>

      <div className="lc-label mono">Said</div>
      <blockquote className="lc-said">
        “{f.postText.length > 150 ? f.postText.slice(0, 147).trimEnd() + "…" : f.postText}”{" "}
        <a href={f.postUrl} target="_blank" rel="noreferrer">Open the post ↗</a>
      </blockquote>

      <div className="lc-label mono did">Did</div>
      <ul className="lc-flags">
        {flags.map((fl) => (
          <li key={fl.text} className={`lc-flag ${fl.tone}${shown(fl) ? " in" : ""}`}>
            <b className="display">{fl.text}</b>
            {fl.note && <span className="mono">{fl.note}</span>}
          </li>
        ))}
      </ul>

      <div className="lc-chart">
        <div className="lc-meter mono" aria-live="off">
          <span>{scanning ? "reading the chain" : clock(minute)}</span>
          <span>
            If you bought on the call{" "}
            <b style={{ color: fcol }}>{follower == null ? "—" : fmtPct(follower)}</b>
          </span>
        </div>
        <svg viewBox={`0 0 ${W} ${H + 18}`} width="100%" role="img" aria-label={`$${f.symbol} price from 35 minutes before the post to 24 hours after, with the caller's buys and sells`} style={{ display: "block", overflow: "visible" }}>
          <defs>
            <linearGradient id={`fill-${f.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ff6a13" stopOpacity=".32" />
              <stop offset="1" stopColor="#ff6a13" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`clip-${f.id}`}><rect x="0" y="-20" width={head} height={H + 40} /></clipPath>
          </defs>
          {f.insider.boughtBefore && <rect x="0" y="0" width={x0} height={H} fill="#2b4bff" opacity=".14" />}
          {f.insider.boughtBefore && <text x="4" y="11" className="lc-ax" style={{ fill: "#8fadff" }}>BOUGHT</text>}
          <g clipPath={`url(#clip-${f.id})`}>
            <path d={area} fill={`url(#fill-${f.id})`} />
            <path d={path} fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
          </g>
          <line x1={x0} y1="0" x2={x0} y2={H} stroke="#fff" strokeWidth="1.4" strokeDasharray="4 3" opacity={minute >= 0 || done ? 1 : 0.35} />
          <text x={x0 + 6} y="11" className="lc-ax">POSTED {hhmm}</text>
          {f.swaps.map(([side, m], k) => {
            const x = xOf(m);
            const y = yOf(priceAt(m));
            const on = done || (!scanning && minute >= m);
            return side === "buy" ? (
              <polygon key={k} className={`lc-mk${on ? " in" : ""}`} points={`${x},${y + 6} ${x + 6},${y + 16} ${x - 6},${y + 16}`} style={{ fill: "#8fadff" }} />
            ) : (
              <polygon key={k} className={`lc-mk${on ? " in" : ""}`} points={`${x - 6},${y - 16} ${x + 6},${y - 16} ${x},${y - 6}`} style={{ fill: "#ff8a4c" }} />
            );
          })}
          {!done && !scanning && (
            <g>
              <line x1={head} y1="0" x2={head} y2={H} stroke="#ff6a13" strokeWidth="1.5" />
              <circle cx={head} cy={yOf(priceAt(minute))} r="4" fill="#ff6a13" />
            </g>
          )}
          {[[-30, "−30m"], [0, "0"], [60, "+1h"], [360, "+6h"], [1440, "+24h"]].map(([m, l]) => (
            <text key={l} x={Math.min(W - 26, Math.max(0, xOf(m as number) - 6))} y={H + 15} className="lc-tick">{l}</text>
          ))}
        </svg>
        {scanning && (
          <div className="lc-scan mono" aria-hidden="true">
            <span style={{ ["--d" as string]: "0s" }}>post id → {hhmm}:{when.toISOString().slice(17, 19)} UTC</span>
            <span style={{ ["--d" as string]: ".3s" }}>{f.wallets ? `${f.insider.swapsUsed} wallet swaps · Helius` : "no wallet on file · follower view"}</span>
            <span style={{ ["--d" as string]: ".6s" }}>minute candles · CoinGecko</span>
          </div>
        )}
      </div>

      <div className="lc-acts">
        <button type="button" className="lc-btn x" onClick={onShare}><span aria-hidden="true">𝕏</span> Share to X</button>
        <button type="button" className="lc-btn" onClick={onCopy}><span role="status">{copied ? "Copied" : "Copy receipt"}</span></button>
        <Link href={`/r/${f.id}`} className="lc-btn">Full receipt <span className="ar" aria-hidden="true">→</span></Link>
        <button type="button" className="lc-btn icon" onClick={restart} aria-label="Replay the receipt" title="Replay">↻</button>
      </div>
      <div className="lc-foot mono">
        <span>{f.wallets ? `${f.insider.swapsUsed} swaps · Helius + CoinGecko` : "Follower outcome · CoinGecko"}</span>
        <a href={`/api/receipt/${f.id}`} target="_blank" rel="noreferrer" title={`sha256 ${f.sha256}`}>sha256 {f.sha256.slice(0, 4)}…{f.sha256.slice(-4)} · verify</a>
      </div>
    </article>
  );
}
