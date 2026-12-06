import type { Swap } from "@/lib/engine";
import { fmtUsd } from "@/lib/format";

// Server-rendered SVG: price line, post-time rule, their buys and sells as markers.
// `upTo` draws the line and markers only up to that moment, on the full chart's scale,
// so a story can replay the same chart step by step.
export function ReceiptChart({ chart, swaps, calledAt, upTo, label }: { chart: [number, number][]; swaps: Swap[]; calledAt: number; upTo?: number; label?: string }) {
  const W = 1100, Hh = 340, P = { l: 90, r: 16, t: 16, b: 28 };
  if (chart.length < 2) return <p style={{ color: "var(--mute)" }}>Not enough candles for a chart.</p>;
  const t0 = chart[0][0], t1 = chart[chart.length - 1][0];
  const prices = chart.map((c) => c[1]);
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const pad = (hi - lo) * 0.08 || hi * 0.05;
  const y0 = lo - pad, y1 = hi + pad;
  const x = (t: number) => P.l + ((t - t0) / (t1 - t0 || 1)) * (W - P.l - P.r);
  const y = (p: number) => P.t + (1 - (p - y0) / (y1 - y0 || 1)) * (Hh - P.t - P.b);
  // Step line: a pool with no trades in a minute has no candle, so the price holds
  // flat until the next trade instead of being drawn as a made-up slope.
  const shown = upTo == null ? chart : chart.filter((c) => c[0] <= upTo);
  const path = shown
    .map((c, k) => (k ? `H${x(c[0]).toFixed(1)}V${y(c[1]).toFixed(1)}` : `M${x(c[0]).toFixed(1)},${y(c[1]).toFixed(1)}`))
    .join("");
  const marks = swaps.filter((s) => s.ts >= t0 && s.ts <= Math.min(t1, upTo ?? Infinity) && s.priceUsd > 0).slice(-80);
  const ticks = [lo, (lo + hi) / 2, hi];
  const fmtT = (t: number) => new Date(t).toISOString().slice(5, 16).replace("T", " ");
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} role="img" aria-label={label ?? "Price around the call with their trades marked"} style={{ width: "100%", height: "auto", margin: "16px 0 8px" }}>
      {ticks.map((p, k) => (
        <g key={k}>
          <line x1={P.l} x2={W - P.r} y1={y(p)} y2={y(p)} stroke="var(--line)" />
          <text x={P.l - 8} y={y(p) + 4} textAnchor="end" fontSize="11" fill="var(--mute)">{fmtUsd(p)}</text>
        </g>
      ))}
      <text x={P.l} y={Hh - 6} fontSize="11" fill="var(--mute)">{fmtT(t0)} UTC</text>
      <text x={W - P.r} y={Hh - 6} fontSize="11" fill="var(--mute)" textAnchor="end">{fmtT(t1)} UTC</text>
      <path d={path} fill="none" stroke="var(--ink)" strokeWidth="1.8" pathLength={1} className="draw" />
      {calledAt >= t0 && calledAt <= t1 && (upTo == null || upTo >= calledAt) && (
        <g>
          <line x1={x(calledAt)} x2={x(calledAt)} y1={P.t} y2={Hh - P.b} stroke="var(--ink)" strokeDasharray="4 4" />
          <text x={x(calledAt) + 6} y={P.t + 12} fontSize="12" fontWeight="600" fill="var(--ink)">Post</text>
        </g>
      )}
      {marks.map((s) => (
        <circle key={s.signature + s.side} cx={x(s.ts)} cy={y(s.priceUsd)} r="5" fill={s.side === "buy" ? "var(--said)" : "var(--did)"} stroke="var(--surface)" strokeWidth="1.5">
          <title>{`${s.side} ${fmtUsd(s.priceUsd)}`}</title>
        </circle>
      ))}
    </svg>
  );
}
