import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getInfluencer, getStats, listInfluencerReceipts } from "@/lib/db";
import { fmtPct, short } from "@/lib/format";
import { fmtDate, fmtMin, initials } from "@/lib/stats-format";
import { ReportWallet } from "@/components/report-wallet";

export default function ScorecardPage({ params }: PageProps<"/scorecards/[handle]">) {
  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "56px max(5vw,16px) 56px" }}>
      <Suspense fallback={<p style={{ color: "var(--mute)" }}>Loading the scorecard…</p>}>
        <Card params={params} />
      </Suspense>
    </main>
  );
}

async function Card({ params }: { params: PageProps<"/scorecards/[handle]">["params"] }) {
  const { handle } = await params;
  const [inf, stats] = await Promise.all([getInfluencer(handle), getStats(handle)]);
  if (!inf || !stats) notFound();
  const calls = await listInfluencerReceipts(inf.id, 50);
  const latest = calls.slice(0, 8).reverse();
  const n = stats.calls;
  const med = stats.median_follower_24h_pct;
  const maxAbs = Math.max(1, ...latest.map((c) => Math.abs(c.follower_24h_pct ?? 0)));

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span aria-hidden="true" className="display" style={{ width: 64, height: 64, borderRadius: 99, background: "var(--inv)", color: "var(--inv-ink)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 22 }}>{initials(inf.handle)}</span>
          <div>
            <h1 className="display" style={{ margin: 0, fontSize: 36, fontWeight: 700 }}>@{inf.handle}</h1>
            <p style={{ margin: 0, color: "var(--mute)" }}>
              {inf.name} on {inf.platform === "x" ? "X" : "Telegram"} · {n} call{n === 1 ? "" : "s"} tracked{n ? ` since ${fmtDate(stats.first_call_at)}` : ""}
            </p>
          </div>
        </div>
        <Link href="/" className="btn lift">Check a new call <span className="ar" aria-hidden="true">→</span></Link>
      </div>

      <section aria-label="Record" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 16, marginTop: 32 }}>
        <Tile label="Median follower return at 24h" value={fmtPct(med)} note={`across ${n} call${n === 1 ? "" : "s"}`} tone={med == null ? undefined : med < 0 ? "did" : "said"} d={0} />
        <Tile label="Bought before calling" value={`${stats.bought_before}`} note={`of ${n}`} d={1} />
        <Tile label="Sold within 24h of calling" value={`${stats.sold_within_24h}`} note={`of ${n}`} d={2} />
        <Tile label="Median time to first sell" value={fmtMin(stats.median_first_sell_min)} note="after the post" d={3} />
      </section>

      <section aria-labelledby="lc-h" className="reveal card" style={{ marginTop: 24, padding: 24 }}>
        <h2 id="lc-h" className="display" style={{ margin: "0 0 14px", fontSize: 20, fontWeight: 700 }}>Latest {latest.length} calls, follower return at 24h</h2>
        {latest.length === 0 ? (
          <p style={{ margin: 0, color: "var(--mute)" }}>No receipts with sourced wallets yet.</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {latest.map((c, k) => {
              const v = c.follower_24h_pct;
              const col = v == null ? "var(--mute)" : v < 0 ? "var(--did)" : "var(--said)";
              return (
                <li key={c.receipt_id} style={{ display: "grid", gridTemplateColumns: "92px 110px 1fr 80px", gap: 12, alignItems: "center", padding: "6px 0" }}>
                  <span className="mono" style={{ fontSize: 13, color: "var(--mute)" }}>{fmtDate(c.called_at)}</span>
                  <Link href={`/r/${c.receipt_id}`} style={{ fontWeight: 600 }}>${c.symbol ?? short(c.mint)}</Link>
                  <div style={{ height: 14, background: "var(--soft)", borderRadius: 4, overflow: "hidden" }}>
                    <div className="grow" style={{ ["--d" as string]: `${0.1 + k * 0.06}s`, height: "100%", width: `${(Math.abs(v ?? 0) / maxAbs) * 100}%`, background: col }} />
                  </div>
                  <span className="mono" style={{ textAlign: "right", fontWeight: 600, color: col }}>{v == null ? "pending" : fmtPct(v)}</span>
                </li>
              );
            })}
          </ul>
        )}
        <p style={{ margin: "12px 0 0", fontSize: 12, color: "var(--mute)" }}>Data by CoinGecko</p>
      </section>

      <section aria-labelledby="w-h" className="reveal card" style={{ marginTop: 24, padding: 24 }}>
        <h2 id="w-h" className="display" style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 700 }}>Wallets we track for @{inf.handle}</h2>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {inf.wallets.map((w) => (
            <li key={w.address} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
              <a className="mono" href={`https://solscan.io/account/${w.address}`} target="_blank" rel="noreferrer" title={w.address}>{short(w.address)}</a>
              <span style={{ fontSize: 14, color: "var(--mute)" }}>
                Linked by: <a href={w.source_url} target="_blank" rel="noreferrer">{w.source}</a>
              </span>
              {w.disputed && <span style={{ fontSize: 13, fontWeight: 600, color: "var(--did)" }}>Disputed, not counted</span>}
            </li>
          ))}
        </ul>
        <p style={{ margin: "14px 0 10px", fontSize: 14, color: "var(--mute)" }}>We only track wallets with a public source. Think one is wrong?</p>
        <ReportWallet wallets={inf.wallets.map((w) => w.address)} />
      </section>
    </>
  );
}

function Tile({ label, value, note, tone, d }: { label: string; value: string; note: string; tone?: "said" | "did"; d: number }) {
  return (
    <div className="rise card" style={{ ["--d" as string]: `${0.1 + d * 0.08}s`, padding: 20 }}>
      <div style={{ fontSize: 13, color: "var(--mute)" }}>{label}</div>
      <div className="mono" style={{ fontSize: 34, fontWeight: 600, color: tone ? `var(--${tone})` : "var(--ink)" }}>{value}</div>
      <div style={{ fontSize: 13, color: "var(--mute)" }}>{note}</div>
    </div>
  );
}
