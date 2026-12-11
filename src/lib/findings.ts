// Headline finding for the home page, computed from every stored receipt.
// One row per call (the latest receipt for it), so a call opened twice counts once.

/** Handles whose wallets are the project's own demo wallets, not real callers. */
export const DEMO_HANDLES = new Set(["southen13"]);

export type CallFact = {
  call_id: string;
  computed_at: string;
  follower_24h_pct: number | null;
  bought_before: boolean;
  sold_within_24h: boolean;
  sourced: boolean;
  call: { handle: string | null } | null;
};

export type Finding = {
  calls: number;
  callers: number;
  /** Calls with a 24h follower return, and the callers behind them. */
  scored: number;
  scoredCallers: number;
  /** Of those, how many were down after 24 hours. */
  down24: number;
  median24: number | null;
  /** Calls where we have the caller's sourced wallet. */
  sourced: number;
  boughtBefore: number;
  soldWithin24h: number;
};

export function summarize(rows: CallFact[]): Finding {
  const latest = new Map<string, CallFact>();
  for (const r of rows) {
    const h = r.call?.handle?.toLowerCase() ?? null;
    if (h && DEMO_HANDLES.has(h)) continue;
    const prev = latest.get(r.call_id);
    if (!prev || r.computed_at > prev.computed_at) latest.set(r.call_id, r);
  }
  const calls = [...latest.values()];
  const has24 = (c: CallFact) => c.follower_24h_pct != null && Number.isFinite(c.follower_24h_pct);
  const handles = (cs: CallFact[]) => new Set(cs.map((c) => c.call?.handle?.toLowerCase()).filter(Boolean)).size;
  const r24 = calls.filter(has24).map((c) => c.follower_24h_pct as number).sort((a, b) => a - b);
  const mid = r24.length >> 1;
  const median24 = r24.length ? (r24.length % 2 ? r24[mid] : (r24[mid - 1] + r24[mid]) / 2) : null;
  const src = calls.filter((c) => c.sourced);
  return {
    calls: calls.length,
    callers: handles(calls),
    scored: r24.length,
    scoredCallers: handles(calls.filter(has24)),
    down24: r24.filter((v) => v < 0).length,
    median24,
    sourced: src.length,
    boughtBefore: src.filter((c) => c.bought_before).length,
    soldWithin24h: src.filter((c) => c.sold_within_24h).length,
  };
}
