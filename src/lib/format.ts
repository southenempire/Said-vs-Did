// Display helpers shared by pages and the share card.

export function fmtUsd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "–";
  if (v === 0) return "$0";
  if (v >= 1) return `$${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  // Small prices: 3 significant digits, e.g. $0.00000177
  const zeros = Math.max(0, -Math.floor(Math.log10(v)) - 1);
  return `$${v.toFixed(Math.min(20, zeros + 3))}`;
}

export function fmtPct(v: number | null | undefined, sign = true): string {
  if (v == null || !Number.isFinite(v)) return "–";
  const r = Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v);
  const s = sign ? (r > 0 ? "+" : r < 0 ? "−" : "") : "";
  return `${s}${Math.abs(r)}%`;
}

export function fmtAmount(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** Signed offset from the post, e.g. "−1h 50m" or "+25m". */
export function fmtRel(ms: number): string {
  const s = ms < 0 ? "−" : "+";
  let m = Math.round(Math.abs(ms) / 60000);
  if (m < 1) return `${s}<1m`;
  const d = Math.floor(m / 1440);
  m -= d * 1440;
  const h = Math.floor(m / 60);
  m -= h * 60;
  const parts = [d ? `${d}d` : "", h ? `${h}h` : "", m || (!d && !h) ? `${m}m` : ""].filter(Boolean);
  return s + parts.join(" ");
}

export function short(a: string, n = 4): string {
  return a.length > 2 * n + 1 ? `${a.slice(0, n)}…${a.slice(-n)}` : a;
}
