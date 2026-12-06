import type { Swap } from "@/lib/engine";
import { fmtAmount } from "@/lib/format";

// Server-rendered candle chart from the UI design: candles built from the receipt's
// minute closes, the post as a dashed rule with a label, the time after the post
// tinted, and their buys (▲ below) and sells (▼ above) marked with amounts.
// `upTo` shows only what had happened by that moment, on the full chart's scale,
// so the receipt story can replay the same chart step by step.

type C = { t: number; o: number; h: number; l: number; c: number };
const NICE = [1, 5, 15, 30, 60, 240, 1440];
const W = 1000, PH = 300, H = 340;

/** Candle width in minutes for a chart, aiming at about 60 candles. */
export function candleMinutes(chart: [number, number][]): number {
  if (chart.length < 2) return 1;
  const span = (chart[chart.length - 1][0] - chart[0][0]) / 60_000;
  return NICE.find((m) => span / m <= 72) ?? 1440;
}

export function candleLabel(chart: [number, number][]): string {
  const m = candleMinutes(chart);
  return m < 60 ? `${m}-minute candles` : m < 1440 ? `${m / 60}-hour candles` : "daily candles";
}

function toCandles(chart: [number, number][], minutes: number): C[] {
  const size = minutes * 60_000;
  const out: C[] = [];
  let prevClose: number | null = null;
  for (const [t, p] of chart) {
    const b = Math.floor(t / size) * size;
    const last = out[out.length - 1];
    if (last && last.t === b) {
      last.h = Math.max(last.h, p);
      last.l = Math.min(last.l, p);
      last.c = p;
    } else {
      const o = prevClose ?? p; // a candle opens where the last one closed
      out.push({ t: b, o, h: Math.max(o, p), l: Math.min(o, p), c: p });
    }
    prevClose = p;
  }
  return out;
}

const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);

export function ReceiptChart({ chart, swaps, calledAt, upTo, label }: { chart: [number, number][]; swaps: Swap[]; calledAt: number; upTo?: number; label?: string }) {
  if (chart.length < 2) return <p style={{ color: "var(--mute)" }}>Not enough candles for a chart.</p>;
  const minutes = candleMinutes(chart);
  const size = minutes * 60_000;
  const candles = toCandles(chart, minutes);
  const t0 = candles[0].t, t1 = candles[candles.length - 1].t + size;
  const lo = Math.min(...candles.map((c) => c.l)), hi = Math.max(...candles.map((c) => c.h));
  const pad = (hi - lo) * 0.12 || hi * 0.05;
  const y0 = lo - pad, y1 = hi + pad;
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * W;
  // Top margin leaves room above the highest candle for sell markers and the post label.
  const y = (p: number) => 72 + (1 - (p - y0) / (y1 - y0 || 1)) * (PH - 72 - 52);
  const cw = Math.max(1.5, Math.min(12, (W / candles.length) * 0.6));
  const cut = upTo == null ? W : Math.max(0, Math.min(W, x(upTo)));
  const clipId = `cut-${Math.round(cut)}-${candles.length}`;

  // Their trades, merged per candle and side so markers never pile up.
  const groups = new Map<string, { side: "buy" | "sell"; t: number; amount: number; price: number }>();
  for (const s of swaps) {
    if (s.ts < t0 || s.ts > t1 || (upTo != null && s.ts > upTo)) continue;
    const b = Math.floor(s.ts / size) * size;
    const k = `${b}:${s.side}`;
    const g = groups.get(k) ?? { side: s.side, t: s.ts, amount: 0, price: 0 };
    g.amount += s.tokenAmount;
    const candle = candles.find((c) => c.t === b);
    g.price = s.side === "buy" ? (candle?.l ?? s.priceUsd) : (candle?.h ?? s.priceUsd);
    groups.set(k, g);
  }
  const marks = [...groups.values()].sort((a, b) => a.t - b.t).slice(-8);
  const showPost = calledAt >= t0 && calledAt <= t1 && (upTo == null || upTo >= calledAt);
  const px = x(calledAt);
  const ticks = 5;
  const tickTimes = Array.from({ length: ticks }, (_, i) => t0 + ((t1 - t0) * i) / (ticks - 1));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? "Price around the call with their trades marked"} style={{ display: "block", width: "100%", height: "auto", marginTop: 14, overflow: "visible" }}>
      <defs><clipPath id={clipId}><rect x="0" y="0" width={cut} height={PH + 10} /></clipPath></defs>
      <g style={{ stroke: "var(--line)" }} strokeWidth="1">
        {[60, 130, 200, 270].map((gy) => <line key={gy} x1="0" y1={gy} x2={W} y2={gy} />)}
      </g>
      {showPost && <rect x={px} y="0" width={Math.max(0, cut - px)} height={PH} fill="#FF6A13" fillOpacity="0.06" />}
      <g clipPath={`url(#${clipId})`}>
        <g className="wipe">
          {candles.map((c) => {
            const cx = x(c.t + size / 2);
            const up = c.c >= c.o;
            const col = up ? "var(--said)" : "var(--did)";
            const top = y(Math.max(c.o, c.c)), bot = y(Math.min(c.o, c.c));
            return (
              <g key={c.t}>
                <line x1={cx} y1={y(c.h)} x2={cx} y2={y(c.l)} style={{ stroke: col }} strokeWidth="1.5" />
                <rect x={cx - cw / 2} y={top} width={cw} height={Math.max(1.5, bot - top)} style={{ fill: col }} />
              </g>
            );
          })}
        </g>
      </g>
      {showPost && (
        <g className="pop" style={{ ["--d" as string]: "1.2s" }}>
          <line x1={px} y1="0" x2={px} y2={PH} style={{ stroke: "var(--ink)" }} strokeWidth="2" strokeDasharray="6 4" />
          <rect x={px > 140 ? px - 136 : px + 8} y="4" width="128" height="24" rx="5" style={{ fill: "var(--ink)" }} />
          <text x={(px > 140 ? px - 136 : px + 8) + 10} y="21" fontSize="13" fontWeight="600" style={{ fill: "var(--surface)" }}>Post · {hhmm(calledAt)}</text>
        </g>
      )}
      {marks.map((m, i) => {
        const mx = x(m.t);
        const my = y(m.price);
        const d = `${(0.8 + i * 0.2).toFixed(1)}s`;
        const anchor = mx > W - 80 ? "end" : mx < 80 ? "start" : "middle";
        const sx = mx > W - 90 ? mx - 12 : mx + 12;
        return m.side === "buy" ? (
          <g key={`${m.t}b`} className="pop" style={{ ["--d" as string]: d }}>
            <polygon points={`${mx},${my + 12} ${mx - 8.7},${my + 28} ${mx + 8.7},${my + 28}`} style={{ fill: "var(--said)" }} />
            <text x={mx} y={my + 46} textAnchor={anchor} fontSize="12" fontWeight="600" style={{ fill: "var(--said)", stroke: "var(--surface)", strokeWidth: 4, paintOrder: "stroke" }}>Buy {fmtAmount(m.amount)}</text>
          </g>
        ) : (
          <g key={`${m.t}s`} className="pop" style={{ ["--d" as string]: d }}>
            <polygon points={`${mx - 8.7},${my - 28} ${mx + 8.7},${my - 28} ${mx},${my - 12}`} style={{ fill: "var(--did)" }} />
            <text x={sx} y={my - 26} textAnchor={mx > W - 90 ? "end" : "start"} fontSize="12" fontWeight="600" style={{ fill: "var(--did)", stroke: "var(--surface)", strokeWidth: 4, paintOrder: "stroke" }}>Sell {fmtAmount(m.amount)}</text>
          </g>
        );
      })}
      <g fontSize="12" style={{ fill: "var(--mute)", fontFamily: "var(--font-mono-jb), monospace" }}>
        {tickTimes.map((t, i) => (
          <text key={i} x={x(t)} y="326" textAnchor={i === 0 ? "start" : i === ticks - 1 ? "end" : "middle"}>{hhmm(t)}</text>
        ))}
      </g>
    </svg>
  );
}
