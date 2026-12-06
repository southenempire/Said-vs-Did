import { Suspense } from "react";
import Link from "next/link";
import { listStats } from "@/lib/db";
import { fmtPct } from "@/lib/format";
import { fmtDate, initials } from "@/lib/stats-format";

export default function Scorecards() {
  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "72px max(5vw,16px) 56px" }}>
      <h1 className="display" style={{ margin: 0, fontSize: 44, fontWeight: 700, letterSpacing: "-0.02em" }}>Scorecards</h1>
      <p style={{ margin: "10px 0 28px", fontSize: 17, color: "var(--mute)", maxWidth: 640 }}>
        Every influencer we track, with the wallets they publicly linked to themselves and the source for each.
      </p>
      <Suspense fallback={<p style={{ color: "var(--mute)" }}>Loading…</p>}>
        <List />
      </Suspense>
    </main>
  );
}

async function List() {
  const rows = await listStats().catch(() => []);
  if (!rows.length) return <p className="card" style={{ padding: 24, margin: 0 }}>No influencers with sourced wallets yet.</p>;
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: 16 }}>
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/scorecards/${r.handle}`} className="card lift" style={{ display: "block", padding: 20, color: "var(--ink)", textDecoration: "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span aria-hidden="true" className="display" style={{ width: 40, height: 40, borderRadius: 99, background: "var(--soft)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>{initials(r.handle)}</span>
              <div>
                <div style={{ fontWeight: 600 }}>@{r.handle}</div>
                <div style={{ fontSize: 13, color: "var(--mute)" }}>{r.wallets} sourced wallet{r.wallets === 1 ? "" : "s"}</div>
              </div>
            </div>
            <div style={{ marginTop: 14, fontSize: 14, color: "var(--mute)" }}>
              {r.calls ? <>{r.calls} call{r.calls === 1 ? "" : "s"} since {fmtDate(r.first_call_at)} · median follower 24h <span className="mono" style={{ color: "var(--ink)", fontWeight: 600 }}>{fmtPct(r.median_follower_24h_pct)}</span></> : "No receipts yet"}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
