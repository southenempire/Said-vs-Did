import { Suspense } from "react";
import Link from "next/link";
import { listStats, type InfluencerStats } from "@/lib/db";
import { fmtPct } from "@/lib/format";
import { initials } from "@/lib/stats-format";

const words = "Who holds what they call".split(" ");
const SORTS = [
  { key: "median", label: "Follower median 24h" },
  { key: "bought", label: "Bought before calling" },
  { key: "sold", label: "Sold within 24h" },
  { key: "calls", label: "Most calls" },
] as const;
type SortKey = (typeof SORTS)[number]["key"];

export default function Leaderboard({ searchParams }: PageProps<"/leaderboard">) {
  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "72px max(5vw,16px) 56px" }}>
      <h1 className="display" style={{ margin: 0, fontSize: "clamp(40px,6vw,68px)", lineHeight: 1.02, letterSpacing: "-0.03em", fontWeight: 700 }}>
        {words.map((w, i) => (
          <span key={i}><span className="w"><span style={{ ["--d" as string]: `${0.08 + i * 0.06}s` }}>{w}</span></span> </span>
        ))}
      </h1>
      <Suspense fallback={<p style={{ color: "var(--mute)" }}>Loading the board…</p>}>
        <Board searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const share = (n: number, of: number) => (of ? n / of : 0);

function sortRows(rows: InfluencerStats[], key: SortKey) {
  const r = rows.filter((x) => x.calls > 0);
  const by: Record<SortKey, (a: InfluencerStats, b: InfluencerStats) => number> = {
    // Lowest follower outcome first: the board is about who their calls cost.
    median: (a, b) => (a.median_follower_24h_pct ?? 0) - (b.median_follower_24h_pct ?? 0),
    bought: (a, b) => share(b.bought_before, b.calls) - share(a.bought_before, a.calls),
    sold: (a, b) => share(b.sold_within_24h, b.calls) - share(a.sold_within_24h, a.calls),
    calls: (a, b) => b.calls - a.calls,
  };
  return r.sort((a, b) => by[key](a, b) || b.calls - a.calls);
}

async function Board({ searchParams }: { searchParams: PageProps<"/leaderboard">["searchParams"] }) {
  const sp = await searchParams;
  const key = (SORTS.find((s) => s.key === sp.sort)?.key ?? "median") as SortKey;
  const all = await listStats().catch(() => []);
  const rows = sortRows(all, key);
  const receipts = rows.reduce((n, r) => n + r.calls, 0);
  return (
    <>
      <p className="rise" style={{ ["--d" as string]: ".15s", margin: "18px 0 0", fontSize: 18, color: "var(--mute)", maxWidth: 680 }}>
        {all.length} influencer{all.length === 1 ? "" : "s"} with publicly linked Solana wallets, ranked on {receipts} receipt{receipts === 1 ? "" : "s"}. Facts only: when they bought, when they sold, and what followers got.
      </p>
      <nav aria-label="Rank by" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "28px 0 16px" }}>
        {SORTS.map((s) => (
          <Link key={s.key} href={`/leaderboard?sort=${s.key}`} aria-current={s.key === key ? "page" : undefined} style={{ minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 14px", borderRadius: 8, textDecoration: "none", fontSize: 14, border: `1px solid ${s.key === key ? "var(--ink)" : "var(--line)"}`, background: s.key === key ? "var(--inv)" : "var(--surface)", color: s.key === key ? "var(--inv-ink)" : "var(--ink)", fontWeight: s.key === key ? 600 : 500 }}>
            {s.label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <div className="card" style={{ padding: 28 }}>
          <p style={{ margin: 0, fontSize: 17 }}>No ranked influencers yet.</p>
          <p style={{ margin: "6px 0 0", color: "var(--mute)" }}>
            A receipt counts here only when every wallet in it was publicly linked to the influencer. <Link href="/">Check a call</Link> to add one.
          </p>
        </div>
      ) : (
        <div className="card" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 15 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--mute)", fontSize: 13 }}>
                <th style={{ padding: "14px 16px", fontWeight: 500 }}>#</th>
                <th style={{ padding: "14px 8px", fontWeight: 500 }}>Influencer</th>
                <th style={{ padding: "14px 8px", fontWeight: 500, textAlign: "right" }}>Calls</th>
                <th style={{ padding: "14px 8px", fontWeight: 500, textAlign: "right" }}>Follower median 24h</th>
                <th style={{ padding: "14px 8px", fontWeight: 500, textAlign: "right" }}>Bought before calling</th>
                <th style={{ padding: "14px 16px", fontWeight: 500, textAlign: "right" }}>Sold within 24h</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, k) => {
                const med = r.median_follower_24h_pct;
                return (
                  <tr key={r.id} className="row" style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="mono" style={{ padding: "12px 16px", color: "var(--mute)" }}>{k + 1}</td>
                    <td style={{ padding: "12px 8px" }}>
                      <Link href={`/scorecards/${r.handle}`} style={{ display: "inline-flex", alignItems: "center", gap: 10, color: "var(--ink)", textDecoration: "none", fontWeight: 600, minHeight: 44 }}>
                        <span aria-hidden="true" className="display" style={{ width: 32, height: 32, borderRadius: 99, background: "var(--soft)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13 }}>{initials(r.handle)}</span>
                        @{r.handle}
                      </Link>
                    </td>
                    <td className="mono" style={{ padding: "12px 8px", textAlign: "right" }}>{r.calls}</td>
                    <td className="mono" style={{ padding: "12px 8px", textAlign: "right", fontWeight: 600, color: med == null ? "var(--mute)" : med < 0 ? "var(--did)" : "var(--said)" }}>{fmtPct(med)}</td>
                    <td className="mono" style={{ padding: "12px 8px", textAlign: "right" }}>{r.bought_before} of {r.calls}</td>
                    <td className="mono" style={{ padding: "12px 16px", textAlign: "right" }}>{r.sold_within_24h} of {r.calls}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 12, fontSize: 13, color: "var(--mute)" }}>
        <span>Only wallets with a public source are counted · newest receipt per call</span>
        <span>Data by CoinGecko · Wallet history via Helius</span>
      </div>
    </>
  );
}
