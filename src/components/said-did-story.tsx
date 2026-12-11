"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Featured } from "@/data/featured";
import { fmtPct } from "@/lib/format";

// Home page story: two phones side by side with synced clocks. "Said" is the caller's
// feed on X, "Did" is their wallet. Scrolling the chapters moves both clocks through the
// real call: the buys before the post, the post, the sells, and the follower a day later.
// Every swap, time and amount comes from the stored receipt.

const fmtAmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}K` : n.toFixed(0));
const money = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const hms = (ms: number) => new Date(ms).toISOString().slice(11, 19);
const shortMints = (s: string) => s.replace(/(?:solana:)?([1-9A-HJ-NP-Za-km-z]{4})[1-9A-HJ-NP-Za-km-z]{24,36}([1-9A-HJ-NP-Za-km-z]{4})/g, "$1…$2");

type Chapter = { at: number; node: React.ReactNode; clock?: boolean };

export function SaidDidStory({ f, form }: { f: Featured; form: React.ReactNode }) {
  const amounts = f.amounts;
  const priceAt = useMemo(() => (m: number) => {
    let v = f.chart[0][1];
    for (const c of f.chart) { if (c[0] <= m) v = c[1]; else break; }
    return v;
  }, [f]);
  const i = f.insider;
  const buyAt = i.boughtBefore && i.hoursBeforeCall != null ? -i.hoursBeforeCall * 60 : -30;
  const sellAt = i.firstSellAfterCallMin ?? 60;
  const h24 = f.follower.returnsPct.h24;
  const name = f.name ?? `@${f.handle}`;
  const sold = Math.round(i.soldPct.h1);
  const bought = amounts.reduce((t, a, k) => (f.swaps[k][0] === "buy" && f.swaps[k][1] <= 0 ? t + a : t), 0);

  const chapters: Chapter[] = [
    {
      at: 1440,
      node: (
        <>
          <h1 className="st-h1">They said buy.<br />Their wallet sold.</h1>
          <p className="st-p">Paste any call from X or Telegram. We line up the post with the caller&apos;s wallet, minute by minute.</p>
          <div className="st-form">{form}</div>
          <p className="st-note">On the phones: {name} calls ${f.symbol}. Scroll to replay it.</p>
        </>
      ),
    },
    {
      at: buyAt,
      clock: true,
      node: (
        <>
          <h2 className="st-h2">Rewind.<br />First, they buy.</h2>
          <p className="st-p">{Math.round(-buyAt)} minutes before posting, {name}&apos;s wallet buys {fmtAmt(bought)} ${f.symbol}.</p>
        </>
      ),
    },
    {
      at: 0,
      clock: true,
      node: (
        <>
          <h2 className="st-h2">Then <Pfp handle={f.handle} className="st-chip" /> posts.</h2>
          <p className="st-p">“{shortMints(f.postText.split("\n")[0])}” Followers see it at {hms(f.calledAt).slice(0, 5)} UTC and start buying.</p>
        </>
      ),
    },
    {
      at: sellAt,
      clock: true,
      node: (
        <>
          <h2 className="st-h2">Then they sell.</h2>
          <p className="st-p">{Math.round(sellAt)} minutes after the post, the selling starts. Within the hour, {sold}% of the bag is gone.</p>
        </>
      ),
    },
    {
      at: 1440,
      node: (
        <>
          <div className="st-loss">{fmtPct(h24)}</div>
          <p className="st-p">What a follower who bought on the post had 24 hours later. The receipt is hashed, so anyone can check it wasn&apos;t edited.</p>
        </>
      ),
    },
  ];

  const refs = useRef<(HTMLElement | null)[]>([]);
  const [m, setM] = useState(1440);
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const line = innerHeight * 0.55;
      const marks = refs.current.map((el, k) => {
        const r = el!.getBoundingClientRect();
        return { y: r.top + r.height / 2, at: chapters[k].at };
      });
      let v = marks[0].at;
      if (line > marks[0].y) {
        v = marks[marks.length - 1].at;
        for (let k = 0; k < marks.length - 1; k++) {
          const a = marks[k], b = marks[k + 1];
          if (line <= b.y) {
            // Hold each chapter's minute while it sits near the line, then move to the next.
            const t = Math.min(1, Math.max(0, ((line - a.y) / (b.y - a.y) - 0.3) / 0.4));
            v = a.at + (b.at - a.at) * t;
            break;
          }
        }
      }
      setM(v);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(read); };
    read();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const now = f.calledAt + m * 60_000;
  const clock = hms(now).slice(0, 5);

  // Wallet state at minute m.
  let held = 0, cost = 0, boughtSoFar = 0;
  f.swaps.forEach(([side, at], k) => {
    if (at > m) return;
    held += side === "buy" ? amounts[k] : -amounts[k];
    if (side === "buy") { cost += amounts[k] * f.callPriceUsd * priceAt(at); boughtSoFar += amounts[k]; }
  });
  held = Math.max(0, held);
  const usd = held * f.callPriceUsd * priceAt(m);
  const basis = boughtSoFar ? (cost * held) / boughtSoFar : 0;
  const pl = usd - basis;
  const pct = (priceAt(m) - 1) * 100;
  const spark = Array.from({ length: 31 }, (_, k) => {
    const mm = -35 + ((m + 35) * k) / 30;
    let h = 0;
    f.swaps.forEach(([side, at], j) => { if (at <= mm) h += side === "buy" ? amounts[j] : -amounts[j]; });
    return Math.max(0, h) * f.callPriceUsd * priceAt(mm);
  });
  const smax = Math.max(1, ...spark);
  const sparkD = spark.map((v, k) => `${k ? "L" : "M"}${((k / 30) * 100).toFixed(1)},${(38 - (v / smax) * 34).toFixed(1)}`).join("");
  const up = pl >= 0;
  const visible = f.swaps.map((s, k) => ({ s, k })).filter(({ s }) => s[1] <= m).reverse();
  const posted = m >= 0;
  const ago = m < 60 ? `${Math.max(1, Math.round(m))}m` : `${Math.round(m / 60)}h`;
  const ms = money(usd);

  return (
    <section className="st" aria-label={`The story of one call: ${name} and $${f.symbol}`}>
      <div className="st-text">
        {chapters.map((c, k) => (
          <div key={k} ref={(el) => { refs.current[k] = el; }} className={`st-chap${k === 0 ? " first" : ""}`}>
            {c.node}
            {c.clock && (
              <div className="st-clock mono"><span>X<b>{hms(f.calledAt + c.at * 60_000)}</b></span><span>Wallet<b>{hms(f.calledAt + c.at * 60_000)}</b></span></div>
            )}
          </div>
        ))}
      </div>

      <div className="st-stage" aria-hidden="true">
        <div className="st-phones">
          <div className="st-ph said">
            <div className="st-tag"><i />Said</div>
            <div className="st-scr xapp">
              <div className="st-isl" />
              <StatusBar time={clock} />
              <div className="x-top"><span className="x-me" /><span className="x-logo">𝕏</span><span /></div>
              <div className="x-tabs"><span>For you</span><span className="on">Following</span></div>
              <div className="x-feed">
                <article className={`x-post${posted ? " in" : ""}${posted && m < sellAt ? " hl" : ""}`}>
                  <Pfp handle={f.handle} className="x-pfp" />
                  <div className="x-body">
                    <div className="x-name"><b>{name}</b> <span>@{f.handle} · {posted ? ago : ""}</span></div>
                    <p className={`x-text${m >= sellAt && i.boughtBefore ? " struck" : ""}`}><s>{shortMints(f.postText)}</s></p>
                    <div className="x-acts">{XICONS.map((d, k) => <svg key={k} viewBox="0 0 24 24"><path d={d} /></svg>)}</div>
                  </div>
                </article>
                {[3, 2, 3].map((n, k) => (
                  <div key={k} className="x-skel"><i /><div>{Array.from({ length: n }, (_, j) => <b key={j} className={j === n - 1 ? "s" : ""} />)}</div></div>
                ))}
              </div>
              <div className="x-nav">{XNAV.map((d, k) => <svg key={k} viewBox="0 0 24 24"><path d={d} /></svg>)}</div>
              <div className="x-fab">+</div>
            </div>
          </div>

          <div className="st-ph did">
            <div className="st-tag"><i />Did</div>
            <div className="st-scr wapp">
              <div className="st-isl" />
              <StatusBar time={clock} light />
              <div className="w-top">
                <span className="w-acct"><Pfp handle={f.handle} className="w-pfp" /><span className="w-pill">{name} ▾</span></span>
                <span className="w-ico"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2" /></svg><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20h4" /></svg></span>
              </div>
              <div className="w-bal">
                <div>
                  <div className="w-amt">{ms.slice(0, -3)}<span>{ms.slice(-3)}</span></div>
                  <small style={{ color: held > 0 ? (up ? "#8fadff" : "#ff8a4c") : "#8b8d94" }}>
                    {held > 0 ? `${up ? "+" : "−"}${money(Math.abs(pl))} (${up ? "+" : "−"}${Math.abs(basis ? (pl / basis) * 100 : 0).toFixed(1)}%)` : "No tokens yet"}
                  </small>
                </div>
                <svg className="w-spark" viewBox="0 0 100 40" preserveAspectRatio="none">
                  <path d={sparkD} style={{ stroke: up ? "#8fadff" : "#ff8a4c" }} />
                  <circle cx="100" cy={(38 - (spark[30] / smax) * 34).toFixed(1)} r="2.4" style={{ fill: up ? "#8fadff" : "#ff8a4c" }} />
                </svg>
              </div>
              <div className="w-acts"><span>↑ Send</span><span>↓ Deposit</span></div>
              <div className="w-tabs"><span>Tokens</span><span className="on">Activity</span><span>Collectibles</span></div>
              <div className="w-tok">
                <i className="display">{f.symbol[0]}</i>
                <div><b>{f.symbol}</b><small>${(f.callPriceUsd * priceAt(m)).toFixed(7)} <em className={pct >= 0 ? "up" : "dn"}>{pct >= 0 ? "+" : "−"}{Math.abs(pct).toFixed(1)}%</em></small></div>
                <div className="r"><b>{money(usd)}</b><small>{fmtAmt(held)}</small></div>
              </div>
              <div className="w-feed">
                {visible.map(({ s: [side, at], k }) => {
                  const v = amounts[k] * f.callPriceUsd * priceAt(at);
                  return (
                    <div key={k} className={`w-tx ${side}`}>
                      <i>⇄</i>
                      <div className="mid"><b>Swapped</b><small>{side === "buy" ? `SOL → ${f.symbol}` : `${f.symbol} → SOL`} · {hms(f.calledAt + at * 60_000).slice(0, 5)}</small></div>
                      <div className="amt"><b>{side === "buy" ? "+" : "−"}{fmtAmt(amounts[k])}</b><small>{v < 1 ? "< $1" : `≈ $${v >= 1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`}</small></div>
                    </div>
                  );
                })}
              </div>
              <div className="w-nav"><span>Home</span><span>Markets</span><span>Trade</span><span className="on">Portfolio</span></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function StatusBar({ time, light }: { time: string; light?: boolean }) {
  return (
    <div className="st-sb" style={{ color: light ? "#fff" : "#0f1419" }}>
      <span>{time}</span>
      <span className="st-sbi"><i /><i /><i /><b /></span>
    </div>
  );
}

/** The caller's profile picture, with their initial if it can't load. */
function Pfp({ handle, className }: { handle: string; className: string }) {
  const [ok, setOk] = useState(true);
  return ok ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className}
      src={`https://unavatar.io/x/${handle}`}
      alt=""
      onError={() => setOk(false)}
      // The image can fail before React hydrates and attaches onError, so check it on mount too.
      ref={(el) => { if (el && el.complete && el.naturalWidth === 0) setOk(false); }}
    />
  ) : (
    <span className={`${className} pfp-fallback`}>{handle[0].toUpperCase()}</span>
  );
}

const XICONS = [
  "M4 5h16v11H9l-5 4z",
  "M7 7h10l-3-3M17 17H7l3 3M7 7v6M17 17v-6",
  "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  "M5 20V10M10 20V4M15 20v-8M20 20v-4",
  "M12 3v12M7 8l5-5 5 5M5 15v5h14v-5",
];
const XNAV = ["M3 11l9-7 9 7v9h-6v-6H9v6H3z", "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5", "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20h4", "M3 6h18v12H3zM3 6l9 7 9-7"];
