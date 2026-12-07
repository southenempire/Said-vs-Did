import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getInfluencer, getStats, listInfluencerReceipts, listSuspected, listPendingSubmissions } from "@/lib/db";
import { fmtPct, short } from "@/lib/format";
import { fmtDate, fmtMin, initials } from "@/lib/stats-format";
import { ReportWallet } from "@/components/report-wallet";
import { CopyLink } from "@/components/copy-link";
import { Odo } from "@/components/odo";
import { CgCredit } from "@/components/cg-credit";

// Influencer scorecard (Scorecard.dc.html).
export default function ScorecardPage({ params }: PageProps<"/scorecards/[handle]">) {
  return (
    <div className="pagebg">
      <main style={{ maxWidth: 1160, margin: "0 auto", padding: "40px max(5vw,16px) 64px", display: "flex", flexDirection: "column", gap: 24 }}>
        <Suspense fallback={<p style={{ color: "var(--mute)" }}>Loading the scorecard…</p>}>
          <Card params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Card({ params }: { params: PageProps<"/scorecards/[handle]">["params"] }) {
  const { handle } = await params;
  const [inf, stats] = await Promise.all([getInfluencer(handle), getStats(handle)]);
  if (!inf || !stats) notFound();
  const [calls, suspected, pending] = await Promise.all([
    listInfluencerReceipts(inf.id, 50),
    listSuspected(inf.handle).catch(() => []),
    listPendingSubmissions(inf.handle).catch(() => []),
  ]);
  const latest = calls.slice(0, 8);
  const n = stats.calls;
  const med = stats.median_follower_24h_pct;
  const share = (k: number) => (n ? `${Math.round((k / n) * 100)}%` : "0%");
  const fs = fmtMin(stats.median_first_sell_min);

  return (
    <>
      <section className="rise" style={{ ["--d" as string]: ".05s", display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
          <div aria-hidden="true" className="display" style={{ width: 72, height: 72, flex: "0 0 auto", borderRadius: "50%", background: "#2B4BFF", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 28 }}>{initials(inf.handle)}</div>
          <div>
            <h1 className="display" style={{ margin: 0, fontSize: 40, lineHeight: 1.05, fontWeight: 700 }}>
              <span className="w"><span style={{ ["--d" as string]: "0.10s" }}>@{inf.handle}</span></span>
            </h1>
            <div style={{ fontSize: 15, color: "var(--mute)" }}>
              {inf.name} on {inf.platform === "x" ? "X" : "Telegram"} · {n} call{n === 1 ? "" : "s"} tracked{n ? ` since ${fmtDate(stats.first_call_at)}` : ""}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <CopyLink path={`/scorecards/${inf.handle}`} label="Share scorecard" style={{ minHeight: 44, padding: "0 16px", border: "1px solid var(--ink)" }} />
          <Link href="/" className="cta" style={{ minHeight: 44, padding: "0 16px", font: "700 16px var(--font-inter), sans-serif" }}>Check a new call <span className="ar" aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section aria-label="Key figures" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 16 }}>
        <div className="rise lift" style={{ ["--d" as string]: "0.15s", background: "var(--inv)", color: "var(--inv-ink)", borderRadius: 14, padding: 20 }}>
          <div style={{ fontSize: 14, color: "#BDBDBD" }}>Median follower return at 24h</div>
          <div className="display" style={{ fontWeight: 700, fontSize: 44, lineHeight: 1.1, color: med != null && med >= 0 ? "#8FADFF" : "#FFB48A" }}>
            {med == null ? "–" : <Odo text={fmtPct(med)} delay={0.3} />}
          </div>
          <div style={{ fontSize: 14, color: "#BDBDBD" }}>across {n} call{n === 1 ? "" : "s"}</div>
        </div>
        {stats.wallets === 0 ? (
          <>
            <Tile label="Bought before calling" value="–" note="No wallet on file" d={0.22} />
            <Tile label="Sold within 24h of calling" value="–" note="No wallet on file" d={0.29} />
            <Tile label="Suspected wallets" value={String(suspected.length)} note="bought before 2+ of their calls" d={0.36} />
          </>
        ) : (
          <>
            <Tile label="Bought before calling" value={<><Odo text={String(stats.bought_before)} delay={0.4} /> of {n}</>} bar={share(stats.bought_before)} color="var(--said)" d={0.22} />
            <Tile label="Sold within 24h of calling" value={<><Odo text={String(stats.sold_within_24h)} delay={0.5} /> of {n}</>} bar={share(stats.sold_within_24h)} color="var(--did)" d={0.29} />
            <Tile label="Median time to first sell" value={fs === "–" ? "–" : <Odo text={fs} delay={0.6} />} note="after the post" d={0.36} />
          </>
        )}
      </section>

      <section aria-labelledby="calls-h" className="rise panel" style={{ ["--d" as string]: ".4s" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, alignItems: "baseline", marginBottom: 12 }}>
          <h2 id="calls-h" className="h2">{latest.length === 1 ? "Latest call" : `Latest ${latest.length} calls`}, follower return at 24h</h2>
          <span style={{ fontSize: 13, color: "var(--mute)" }}><CgCredit /></span>
        </div>
        {latest.length === 0 ? (
          <p style={{ margin: 0, color: "var(--mute)" }}>No receipts yet.</p>
        ) : (
          latest.map((c, k) => {
            const v = c.follower_24h_pct;
            const w = v == null ? 0 : Math.min(Math.abs(v), 100);
            const bd = `${(0.8 + k * 0.05).toFixed(2)}s`;
            return (
              <Link key={c.receipt_id} href={`/r/${c.receipt_id}`} className="row rise" style={{ ["--d" as string]: `${(0.5 + k * 0.05).toFixed(2)}s`, display: "grid", gridTemplateColumns: "92px 84px minmax(0,1fr) minmax(0,1fr) 80px", gap: 12, alignItems: "center", padding: "8px 0", borderTop: "1px solid var(--line)", color: "var(--ink)", textDecoration: "none" }}>
                <span className="mono" style={{ fontSize: 13, color: "var(--mute)", whiteSpace: "nowrap" }}>{fmtDate(c.called_at).replace(/ \d{4}$/, "")}</span>
                <span className="mono" style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis" }}>${c.symbol ?? short(c.mint)}</span>
                <div style={{ display: "flex", justifyContent: "flex-end", height: 16 }}>
                  <div className="grow-r" style={{ ["--d" as string]: bd, height: "100%", width: v != null && v < 0 ? `${w}%` : 0, background: "var(--did)", borderRadius: "3px 0 0 3px" }} />
                </div>
                <div style={{ display: "flex", height: 16, borderLeft: "2px solid var(--ink)" }}>
                  <div className="grow" style={{ ["--d" as string]: bd, height: "100%", width: v != null && v > 0 ? `${w}%` : 0, background: "var(--said)", borderRadius: "0 3px 3px 0" }} />
                </div>
                <span className="mono" style={{ fontWeight: 600, fontSize: 14, textAlign: "right", color: v == null ? "var(--mute)" : v < 0 ? "var(--did)" : "var(--said)" }}>{v == null ? "pending" : fmtPct(v)}</span>
              </Link>
            );
          })
        )}
      </section>

      <section id="wallets" aria-labelledby="w-h" className="reveal panel">
        <h2 id="w-h" className="h2" style={{ marginBottom: 10 }}>Wallets we track for @{inf.handle}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 12 }}>
          {inf.wallets.map((w) => (
            <div key={w.address} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 14 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
                <a className="mono" href={`https://solscan.io/account/${w.address}`} target="_blank" rel="noreferrer" title={w.address} style={{ fontWeight: 600, fontSize: 15, color: "var(--ink)" }}>{short(w.address)}</a>
                <TierBadge tier={w.tier ?? "verified"} />
              </div>
              <div style={{ fontSize: 14, color: "var(--mute)" }}>{w.tier === "listed" ? "Source: " : "Shown by them: "}<a href={w.source_url} target="_blank" rel="noreferrer">{w.source}</a></div>
              {w.disputed && <div style={{ fontSize: 13, fontWeight: 600, color: "var(--did)" }}>Disputed, not counted</div>}
            </div>
          ))}
        </div>
        <p style={{ margin: "12px 0 10px", fontSize: 14, color: "var(--mute)" }}>
          <b>Verified</b>: they showed the wallet themselves (own post, bio, SNS). <b>Listed</b>: a public KOL tracker lists it for them.
          {pending.length ? ` ${pending.length} more submitted, waiting for review.` : ""} Think one is wrong?
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-start" }}>
          <ReportWallet wallets={inf.wallets.map((w) => w.address)} />
          <Link href={`/wallets/add?h=${inf.handle}`} className="btn-line" style={{ minHeight: 44, padding: "0 16px", display: "inline-flex", alignItems: "center" }}>Add a wallet with its source</Link>
        </div>
      </section>

      <section id="suspected" aria-labelledby="s-h" className="reveal panel">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "baseline", justifyContent: "space-between" }}>
          <h2 id="s-h" className="h2" style={{ margin: 0 }}>Suspected wallets</h2>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--did)" }}>Suspected, on-chain pattern. Not shown to be theirs.</span>
        </div>
        <p style={{ margin: "8px 0 12px", fontSize: 14, color: "var(--mute)" }}>
          Wallets that bought in the 30 minutes before @{inf.handle}&apos;s calls of at least two different tokens. This is a timing pattern only: it can be a fan, a bot or a copy-trader. They are never counted in this scorecard.
        </p>
        {suspected.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: "var(--mute)" }}>No wallet shows this pattern yet. The finder learns from each receipt checked here.</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {suspected.map((sw) => (
              <details key={sw.wallet} style={{ border: "1px dashed var(--line)", borderRadius: 10, padding: "10px 14px" }}>
                <summary style={{ cursor: "pointer", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                  <span className="mono" style={{ fontWeight: 600 }}>{short(sw.wallet)}</span>
                  <span style={{ fontSize: 14, color: "var(--mute)" }}>bought before {sw.tokens_hit} of {sw.tokens_called || sw.tokens_hit} tokens called</span>
                </summary>
                <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 4 }}>
                  {sw.evidence.slice(0, 10).map((e) => (
                    <li key={e.tx} className="mono" style={{ fontSize: 13 }}>
                      {fmtDate(e.ts)} · {short(e.mint)} · bought {Math.round(e.minutes_before)}m before the call{e.volume_usd ? ` · $${Math.round(e.volume_usd).toLocaleString("en-US")}` : ""} · <a href={`https://solscan.io/tx/${e.tx}`} target="_blank" rel="noreferrer">tx</a>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function Tile({ label, value, note, bar, color, d }: { label: string; value: React.ReactNode; note?: string; bar?: string; color?: string; d: number }) {
  return (
    <div className="rise lift panel" style={{ ["--d" as string]: `${d}s`, padding: 20 }}>
      <div style={{ fontSize: 14, color: "var(--mute)" }}>{label}</div>
      <div className="display" style={{ fontWeight: 700, fontSize: 44, lineHeight: 1.1 }}>{value}</div>
      {bar ? (
        <div style={{ height: 8, background: "var(--line)", borderRadius: 4, marginTop: 8 }}>
          <div className="grow" style={{ ["--d" as string]: `${d + 0.3}s`, width: bar, height: "100%", background: color, borderRadius: 4 }} />
        </div>
      ) : (
        <div style={{ fontSize: 14, color: "var(--mute)" }}>{note}</div>
      )}
    </div>
  );
}

function TierBadge({ tier }: { tier: "verified" | "listed" }) {
  const v = tier === "verified";
  return (
    <span style={{ fontSize: 12, fontWeight: 600, padding: "2px 8px", borderRadius: 999, border: `1px solid ${v ? "var(--said)" : "var(--line)"}`, color: v ? "var(--said)" : "var(--mute)" }}>
      {v ? "Verified" : "Listed"}
    </span>
  );
}
