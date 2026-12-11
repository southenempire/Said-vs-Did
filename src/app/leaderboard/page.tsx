import { Suspense } from "react";
import Link from "next/link";
import { listStats, type InfluencerStats } from "@/lib/db";
import { fmtPct } from "@/lib/format";
import { Words } from "@/components/odo";
import { CgCredit } from "@/components/cg-credit";
import { Avatar } from "@/components/avatar";

// Leaderboard (Leaderboard.dc.html).
const SORTS = [
  { key: "worst", label: "Worst for followers" },
  { key: "best", label: "Best for followers" },
  { key: "sold", label: "Most often sold into the call" },
] as const;
type SortKey = (typeof SORTS)[number]["key"];

export default function Leaderboard({ searchParams }: PageProps<"/leaderboard">) {
  return (
    <main style={{ maxWidth: 1160, margin: "0 auto", padding: "48px max(5vw,16px) 64px" }}>
      <h1 className="display" style={{ margin: 0, fontSize: "clamp(44px,6vw,64px)", lineHeight: 1, letterSpacing: "-0.03em", fontWeight: 700, textWrap: "balance", maxWidth: 900 }}>
        <Words text="Who holds what they call" step={0.07} />
      </h1>
      <Suspense fallback={<p style={{ color: "var(--mute)" }}>Loading the board…</p>}>
        <Board searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function sortRows(rows: InfluencerStats[], key: SortKey) {
  const r = rows.filter((x) => x.calls > 0);
  const by: Record<SortKey, (a: InfluencerStats, b: InfluencerStats) => number> = {
    worst: (a, b) => (a.median_follower_24h_pct ?? 0) - (b.median_follower_24h_pct ?? 0),
    best: (a, b) => (b.median_follower_24h_pct ?? 0) - (a.median_follower_24h_pct ?? 0),
    sold: (a, b) => (b.wallets ? pct(b.sold_within_24h, b.calls) : -1) - (a.wallets ? pct(a.sold_within_24h, a.calls) : -1),
  };
  return r.sort((a, b) => by[key](a, b) || b.calls - a.calls);
}

const pill = (on: boolean): React.CSSProperties => ({
  minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 16px", borderRadius: 999, textDecoration: "none", fontSize: 14,
  border: `1px solid ${on ? "var(--ink)" : "var(--line)"}`, background: on ? "var(--inv)" : "var(--surface)", color: on ? "var(--inv-ink)" : "var(--ink)", fontWeight: on ? 600 : 500,
});

function NoWallet() {
  return <span style={{ marginLeft: 8, fontSize: 12, color: "var(--mute)", border: "1px solid var(--line)", borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>no wallet on file</span>;
}

function Dash() {
  return <span className="mono" style={{ fontSize: 14, color: "var(--mute)" }}>–</span>;
}

function Bar({ v, color, d }: { v: number; color: string; d: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ flex: 1, maxWidth: 140, height: 8, background: "var(--line)", borderRadius: 4 }}>
        <div className="grow" style={{ ["--d" as string]: d, width: `${v}%`, height: "100%", background: color, borderRadius: 4 }} />
      </div>
      <span className="mono" style={{ fontSize: 14 }}>{v}%</span>
    </div>
  );
}

async function Board({ searchParams }: { searchParams: PageProps<"/leaderboard">["searchParams"] }) {
  const sp = await searchParams;
  const key = (SORTS.find((s) => s.key === sp.sort)?.key ?? "worst") as SortKey;
  const all = await listStats().catch(() => []);
  const rows = sortRows(all, key);
  const receipts = rows.reduce((n, r) => n + r.calls, 0);
  const th: React.CSSProperties = { padding: "12px 8px", fontWeight: 600 };
  return (
    <>
      <p className="rise" style={{ ["--d" as string]: ".15s", margin: "14px 0 0", fontSize: 17, color: "var(--mute)", maxWidth: 680 }}>
        {rows.length} caller{rows.length === 1 ? "" : "s"}, ranked on {receipts} receipt{receipts === 1 ? "" : "s"}. Facts only: when they bought, when they sold, and what followers got. Callers marked “no wallet on file” are ranked on follower results alone.
      </p>
      <nav aria-label="Rank by" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "28px 0 16px" }}>
        {SORTS.map((s) => (
          <Link key={s.key} href={`/leaderboard?sort=${s.key}`} scroll={false} aria-current={s.key === key ? "page" : undefined} style={pill(s.key === key)}>{s.label}</Link>
        ))}
      </nav>
      <div className="rise lb-table" style={{ ["--d" as string]: ".25s", overflowX: "auto", border: "1px solid var(--line)", borderRadius: 14 }}>
        <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse", fontSize: 15 }}>
          <thead>
            <tr style={{ background: "var(--soft)", textAlign: "left", fontSize: 13, color: "var(--mute)" }}>
              <th style={{ ...th, padding: "12px 16px", width: 48 }}>#</th>
              <th style={th}>Influencer</th>
              <th style={{ ...th, textAlign: "right" }}>Calls</th>
              <th style={{ ...th, textAlign: "right" }}>Follower median 24h</th>
              <th style={th}>Bought before calling</th>
              <th style={{ ...th, padding: "12px 16px 12px 8px" }}>Sold within 24h</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={6} style={{ padding: "20px 16px", color: "var(--mute)" }}>
                No ranked callers yet. <Link href="/">Check a call</Link>.
              </td></tr>
            ) : rows.map((r, k) => {
              const med = r.median_follower_24h_pct;
              const bd = `${(0.6 + k * 0.05).toFixed(2)}s`;
              return (
                <tr key={r.id} className="row rise" style={{ ["--d" as string]: `${(0.35 + k * 0.05).toFixed(2)}s`, borderTop: "1px solid var(--line)" }}>
                  <td className="mono" style={{ padding: "12px 16px", fontWeight: 600, color: "var(--mute)" }}>{k + 1}</td>
                  <td style={{ padding: "12px 8px" }}><span style={{ display: "inline-flex", alignItems: "center", gap: 10, verticalAlign: "middle" }}><Avatar handle={r.handle} size={28} platform={r.platform === "telegram" ? "telegram" : "x"} /><Link href={`/scorecards/${r.handle}`} style={{ fontWeight: 600, color: "var(--ink)" }}>@{r.handle}</Link></span>{!r.wallets && <NoWallet />}</td>
                  <td className="mono" style={{ padding: "12px 8px", textAlign: "right" }}>{r.calls}</td>
                  <td className="mono" style={{ padding: "12px 8px", textAlign: "right", fontWeight: 600, whiteSpace: "nowrap", color: med == null ? "var(--mute)" : med < 0 ? "var(--did)" : "var(--said)" }}>{fmtPct(med)}</td>
                  <td style={{ padding: "12px 8px" }}>{r.wallets ? <Bar v={pct(r.bought_before, r.calls)} color="var(--said)" d={bd} /> : <Dash />}</td>
                  <td style={{ padding: "12px 16px 12px 8px" }}>{r.wallets ? <Bar v={pct(r.sold_within_24h, r.calls)} color="var(--did)" d={bd} /> : <Dash />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ol className="lb-cards" style={{ display: "none", listStyle: "none", margin: 0, padding: 0, gap: 10 }}>
        {rows.length === 0 && <li className="panel" style={{ color: "var(--mute)", fontSize: 15 }}>No ranked influencers yet.</li>}
        {rows.map((r, k) => {
          const med = r.median_follower_24h_pct;
          return (
            <li key={r.id} className="panel rise" style={{ ["--d" as string]: `${(0.3 + k * 0.05).toFixed(2)}s`, display: "grid", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                <span><span className="mono" style={{ color: "var(--mute)", marginRight: 8 }}>{k + 1}</span><Link href={`/scorecards/${r.handle}`} style={{ fontWeight: 600, color: "var(--ink)" }}>@{r.handle}</Link>{!r.wallets && <NoWallet />}</span>
                <span className="mono" style={{ fontWeight: 600, color: med == null ? "var(--mute)" : med < 0 ? "var(--did)" : "var(--said)" }}>{fmtPct(med)}</span>
              </div>
              <div style={{ fontSize: 13, color: "var(--mute)" }}>{r.calls} call{r.calls === 1 ? "" : "s"} · follower median at 24h</div>
              {r.wallets ? (
                <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 12px", alignItems: "center", fontSize: 13 }}>
                  <span>Bought before</span><Bar v={pct(r.bought_before, r.calls)} color="var(--said)" d=".5s" />
                  <span>Sold in 24h</span><Bar v={pct(r.sold_within_24h, r.calls)} color="var(--did)" d=".5s" />
                </div>
              ) : <div style={{ fontSize: 13, color: "var(--mute)" }}>No wallet on file, so only follower results count.</div>}
            </li>
          );
        })}
      </ol>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 12, fontSize: 13, color: "var(--mute)" }}>
        <span>Only wallets with a public source are counted · newest receipt per call</span>
        <CgCredit suffix="wallet history via Helius" />
      </div>
      {rows.length < 10 && (
        <section className="rise panel" style={{ ["--d" as string]: ".4s", marginTop: 28, display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ maxWidth: 640 }}>
            <h2 className="h2" style={{ margin: 0 }}>Why so few?</h2>
            <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--mute)" }}>
              An influencer is ranked only once we hold a wallet with a public source: their own post, their bio, their SNS name, or a KOL tracker page. We never guess. Know one? Add it with the link, then check one of their calls.
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <Link href="/wallets/add" className="cta lift" style={{ minHeight: 48, padding: "0 20px", font: "700 16px var(--font-inter), sans-serif" }}>Add a wallet <span className="ar" aria-hidden="true">→</span></Link>
            <Link href="/" className="btn-line">Check a call</Link>
          </div>
        </section>
      )}
    </>
  );
}
