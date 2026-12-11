import { describe, expect, it } from "vitest";
import { summarize, type CallFact } from "../findings";

const row = (o: Partial<CallFact> & { call_id: string; handle: string }): CallFact => ({
  computed_at: "2026-12-10T00:00:00Z", follower_24h_pct: null, bought_before: false, sold_within_24h: false, sourced: false,
  ...o, call: { handle: o.handle },
});

describe("summarize", () => {
  it("counts each call once, using its latest receipt", () => {
    const f = summarize([
      row({ call_id: "a", handle: "x", follower_24h_pct: 10, computed_at: "2026-12-09T00:00:00Z" }),
      row({ call_id: "a", handle: "x", follower_24h_pct: -50, computed_at: "2026-12-10T00:00:00Z" }),
      row({ call_id: "b", handle: "y", follower_24h_pct: -20 }),
    ]);
    expect(f).toMatchObject({ calls: 2, callers: 2, scored: 2, down24: 2, median24: -35 });
  });

  it("reports the median's own sample: calls with no 24h return yet are left out", () => {
    const f = summarize([
      row({ call_id: "a", handle: "x", follower_24h_pct: -10 }),
      row({ call_id: "b", handle: "y", follower_24h_pct: null }),
    ]);
    expect(f).toMatchObject({ calls: 2, callers: 2, scored: 1, scoredCallers: 1, median24: -10 });
  });

  it("leaves out the demo wallet and counts wallet facts only for sourced calls", () => {
    const f = summarize([
      row({ call_id: "a", handle: "southen13", sourced: true, bought_before: true, sold_within_24h: true }),
      row({ call_id: "b", handle: "x", sourced: true, bought_before: true, sold_within_24h: true, follower_24h_pct: 5 }),
      row({ call_id: "c", handle: "y", sourced: false, bought_before: true }),
    ]);
    expect(f).toMatchObject({ calls: 2, sourced: 1, boughtBefore: 1, soldWithin24h: 1, down24: 0, median24: 5 });
  });
});
