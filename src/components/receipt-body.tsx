import Link from "next/link";
import { Suspense } from "react";
import type { ReceiptBundle } from "@/lib/receipt";
import type { Influencer } from "@/data/influencers";
import { fmtUsd, fmtPct, fmtAmount, fmtRel, short } from "@/lib/format";
import { ReceiptChart, candleLabel } from "@/components/receipt-chart";
import { AnchorButton } from "@/components/anchor-button";
import { CopyLink } from "@/components/copy-link";
import { Odo } from "@/components/odo";
import { initials } from "@/lib/stats-format";
import { CgCredit } from "@/components/cg-credit";
import { MintFactsRow } from "@/components/mint-facts";
import { TopHolders } from "@/components/top-holders";

// The full receipt (Receipt.dc.html), shared by /receipt (fresh) and /r/[id] (stored).
export type StoredMeta = { id: string; sha256: string; anchorSignature: string | null; computedAt: string };

const GREY = "#BDBDBD";

export function ReceiptBody({ b, handle, postUrl, postText, ogUrl, inf, stored }: {
  b: ReceiptBundle; handle: string | null; postUrl: string | null; postText?: string | null; ogUrl: string; inf: Influencer | null; stored: StoredMeta | null;
}) {
  const r = b.receipt;
  const i = r.insider;
  const f = r.follower;
  const platform = postUrl?.includes("t.me/") ? "Telegram" : postUrl ? "X" : "Entered";
  const when = new Date(b.calledAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });
  const followerRows: { label: string; v: number | null }[] = [
    { label: "1 hour", v: f.returnsPct.h1 },
    { label: "24 hours", v: f.returnsPct.h24 },
    { label: "7 days", v: f.returnsPct.d7 },
    { label: "Now", v: f.returnsPct.now },
    { label: "Worst drawdown", v: f.maxDrawdownPct },
  ];
  const maxAbs = Math.max(1, ...followerRows.map((x) => Math.abs(x.v ?? 0)));
  const nearby = b.swaps.filter((s) => s.ts >= b.calledAt - 7 * 864e5 && s.ts <= b.calledAt + 7 * 864e5).slice(-40);
  const sourced = !!inf && b.wallets.every((w) => inf.wallets.some((x) => x.address === w));
  const [entryNum, callNum] = [fmtUsd(i.avgEntryUsd), fmtUsd(r.callPriceUsd)];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "stretch" }}>
        <section aria-label="The call" className="rise panel" style={{ ["--d" as string]: ".05s", flex: "1 1 min(340px, 100%)", minWidth: 0 }}>
          <div style={{ fontSize: 13, color: "var(--mute)", marginBottom: 8 }}>What they said</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div aria-hidden="true" className="display" style={{ width: 44, height: 44, borderRadius: "50%", background: "#2B4BFF", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 18 }}>
              {initials(handle ?? b.token.symbol)}
            </div>
            <div>
              {handle ? <Link href={`/scorecards/${handle}`} style={{ fontWeight: 600, color: "var(--ink)" }}>@{handle}</Link> : <span style={{ fontWeight: 600 }}>Unknown caller</span>}
              <div style={{ fontSize: 13, color: "var(--mute)" }}>{platform} · {when} UTC</div>
            </div>
          </div>
          <blockquote style={{ margin: "16px 0 0", fontSize: 17, lineHeight: 1.5, overflowWrap: "anywhere" }}>
            {postText ? postText : <>Called <strong>${b.token.symbol}</strong> ({b.token.name}).</>}{" "}
            {postUrl && <a href={postUrl} target="_blank" rel="noreferrer" style={{ fontSize: 14 }}>Open the post</a>}
          </blockquote>
          <div className="mono" style={{ marginTop: 14, fontSize: 13, color: "var(--mute)", overflowWrap: "anywhere" }}>
            Mint {short(b.token.address, 6)} · {platform === "X" ? "time from post ID" : platform === "Telegram" ? "time from the post" : "time as entered"}
          </div>
          <Suspense fallback={null}><MintFactsRow mint={b.token.address} /></Suspense>
        </section>

        <section aria-label="Verdict" className="rise" style={{ ["--d" as string]: ".18s", flex: "2 1 min(520px, 100%)", minWidth: 0, background: "var(--inv)", color: "var(--inv-ink)", borderRadius: 14, padding: "clamp(18px, 5vw, 26px)", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 20 }}>
          <div>
            <div style={{ fontSize: 13, color: GREY }}>What their wallets did</div>
            <h1 className="display" style={{ margin: "8px 0 0", fontSize: "clamp(24px, 6.5vw, 38px)", lineHeight: 1.15, fontWeight: 700, textWrap: "balance" }}>
              {r.verdict.split(" ").map((w, k) => (
                <span key={k}><span className="w"><span style={{ ["--d" as string]: `${(0.25 + k * 0.045).toFixed(2)}s` }}>{w}</span></span> </span>
              ))}
            </h1>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 16 }}>
            <Stat label="Their avg entry" value={<Odo text={entryNum} delay={0.4} />} note={i.entryVsCallPct != null ? `${fmtPct(Math.abs(i.entryVsCallPct), false)} ${i.entryVsCallPct < 0 ? "below" : "above"} call price` : "No buy before the call"} hot={i.entryVsCallPct != null && i.entryVsCallPct < 0} />
            <Stat label="Price at call" value={<Odo text={callNum} delay={0.5} />} note={`${new Date(b.calledAt).toISOString().slice(11, 16)} close before the post`} />
            <Stat label="Held at call" value={<Odo text={fmtAmount(i.positionAtCall)} delay={0.6} />} note={`${b.wallets.length} wallet${b.wallets.length > 1 ? "s" : ""}`} />
          </div>
        </section>
      </div>

      <section aria-labelledby="chart-h" className="rise panel" style={{ ["--d" as string]: ".3s" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
          <h2 id="chart-h" className="h2">${b.token.symbol} · {candleLabel(b.chart)}</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: 13, color: "var(--mute)" }}>
            <span style={{ display: "flex", gap: 6, alignItems: "center" }}><svg width="14" height="14" aria-hidden="true"><polygon points="7,1 13,13 1,13" style={{ fill: "var(--said)" }} /></svg>Their buy</span>
            <span style={{ display: "flex", gap: 6, alignItems: "center" }}><svg width="14" height="14" aria-hidden="true"><polygon points="1,1 13,1 7,13" style={{ fill: "var(--did)" }} /></svg>Their sell</span>
            <span style={{ display: "flex", gap: 6, alignItems: "center" }}><svg width="14" height="14" aria-hidden="true"><line x1="7" y1="0" x2="7" y2="14" style={{ stroke: "var(--ink)" }} strokeWidth="2" strokeDasharray="3 2" /></svg>Post time</span>
          </div>
        </div>
        <div className="chart-scroll"><div><ReceiptChart chart={b.chart} swaps={b.swaps} calledAt={b.calledAt} /></div></div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 8, fontSize: 13, color: "var(--mute)" }}>
          <span>{b.pool?.name ?? "Top pool"} · {b.coverage.heliusComplete ? "full wallet history in window" : "busy wallet: history read up to 4,000 transactions"}</span>
          <CgCredit suffix="onchain pool trades and OHLCV" />
        </div>
      </section>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
        <section aria-labelledby="fol-h" className="reveal panel" style={{ flex: "1 1 min(420px, 100%)", minWidth: 0 }}>
          <h2 id="fol-h" className="h2" style={{ marginBottom: 4 }}>If you bought on the call</h2>
          <p style={{ margin: "0 0 14px", fontSize: 14, color: "var(--mute)" }}>Entry at the close of the first minute after the post: {fmtUsd(f.entryUsd)}</p>
          {followerRows.map((x, k) => {
            const c = x.v == null ? "var(--mute)" : x.v < 0 ? "var(--did)" : "var(--said)";
            return (
              <div key={x.label} style={{ display: "grid", gridTemplateColumns: "minmax(80px,110px) minmax(0,1fr) 72px", gap: 12, alignItems: "center", padding: "7px 0" }}>
                <span style={{ fontSize: 15 }}>{x.label}</span>
                <div style={{ height: 14, background: "var(--soft)", borderRadius: 4, overflow: "hidden" }}>
                  <div className="grow" style={{ ["--d" as string]: `${0.2 + k * 0.1}s`, height: "100%", width: `${(Math.abs(x.v ?? 0) / maxAbs) * 100}%`, background: c }} />
                </div>
                <span className="mono" style={{ fontWeight: 600, fontSize: 15, textAlign: "right", color: c }}>{x.v == null ? "pending" : fmtPct(x.v)}</span>
              </div>
            );
          })}
        </section>
        <section aria-labelledby="tr-h" className="reveal panel" style={{ flex: "1 1 min(420px, 100%)", minWidth: 0 }}>
          <h2 id="tr-h" className="h2" style={{ marginBottom: 12 }}>Wallet trades around the call</h2>
          {nearby.length === 0 ? (
            <p style={{ color: "var(--mute)" }}>No swaps of this token from these wallets within 7 days of the call.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "var(--mute)", fontSize: 13 }}>
                    <th style={{ padding: "6px 4px", fontWeight: 500 }}>Time vs post</th>
                    <th style={{ padding: "6px 4px", fontWeight: 500 }}>Side</th>
                    <th style={{ padding: "6px 4px", fontWeight: 500, textAlign: "right" }}>Amount</th>
                    <th style={{ padding: "6px 4px", fontWeight: 500 }}>Wallet</th>
                    <th style={{ padding: "6px 4px", fontWeight: 500 }}>Tx</th>
                  </tr>
                </thead>
                <tbody>
                  {nearby.map((s) => (
                    <tr key={s.signature + s.side} className="row" style={{ borderTop: "1px solid var(--line)" }}>
                      <td className="mono" style={{ padding: "9px 4px", whiteSpace: "nowrap" }}>{fmtRel(s.ts - b.calledAt)}</td>
                      <td style={{ padding: "9px 4px", fontWeight: 600, color: s.side === "buy" ? "var(--said)" : "var(--did)" }}>{s.side === "buy" ? "Buy" : "Sell"}</td>
                      <td className="mono" style={{ padding: "9px 4px", textAlign: "right" }}>{fmtAmount(s.tokenAmount)}</td>
                      <td className="mono" style={{ padding: "9px 4px", whiteSpace: "nowrap" }}>{short(s.wallet)}</td>
                      <td style={{ padding: "9px 4px", whiteSpace: "nowrap" }}><a href={`https://solscan.io/tx/${s.signature}`} target="_blank" rel="noreferrer" className="mono">{short(s.signature)}</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--mute)" }}>
            {sourced && inf ? (
              <>Wallets linked by:{" "}{inf.wallets.filter((w) => b.wallets.includes(w.address)).map((w, k) => <span key={w.address}>{k ? ", " : ""}<a href={w.sourceUrl} target="_blank" rel="noreferrer">{w.source}</a></span>)} · <Link href={`/scorecards/${inf.handle}#wallets`}>Report wrong wallet</Link></>
            ) : b.wallets.length === 0 ? (
              <>No wallet on file for {handle ? `@${handle}` : "this account"} yet, so this shows what followers got. Wallets that bought just before the post are saved and appear on the scorecard as suspected once they repeat. {handle && <Link href={`/wallets/add?h=${encodeURIComponent(handle)}`}>Add a wallet with its source</Link>}</>
            ) : "Wallets as entered for this receipt. They count toward a scorecard only when each one has a public source."}
          </p>
        </section>
      </div>

      <Suspense fallback={null}><TopHolders mint={b.token.address} symbol={b.token.symbol} wallets={b.wallets} pool={b.pool?.address} preBuyers={b.preCallBuys?.map((p) => p.wallet)} /></Suspense>

      <section aria-labelledby="an-h" className="reveal" style={{ background: "var(--surface)", border: "2px solid var(--ink)", borderRadius: 14, padding: 22, display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ flex: "1 1 min(420px, 100%)", minWidth: 0 }}>
          <h2 id="an-h" className="h2">Publish this receipt onchain</h2>
          <p style={{ margin: "4px 0 0", fontSize: 15, color: "var(--mute)" }}>Signs a Solana Memo with the receipt&apos;s SHA-256. Anyone can download the receipt JSON, hash it, and match the memo.</p>
          {stored && (
            <div className="mono" style={{ marginTop: 8, fontSize: 13, color: "var(--mute)", overflowWrap: "anywhere" }}>
              sha256 {stored.sha256.slice(0, 4)}…{stored.sha256.slice(-4)} · {stored.anchorSignature ? "anchored" : "not yet anchored"} ·{" "}
              <a href={`/api/receipt/${stored.id}`} target="_blank" rel="noreferrer" title={`shasum -a 256 of this file is ${stored.sha256}`}>Receipt JSON</a>
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          {stored ? <AnchorButton id={stored.id} anchored={stored.anchorSignature} /> : <span style={{ fontSize: 14, color: "var(--mute)" }}>Saving is off, so this receipt can&apos;t be anchored.</span>}
          <a href={ogUrl} target="_blank" rel="noreferrer" className="btn-line">Share card <span className="ar" aria-hidden="true">→</span></a>
          {stored && <Link href={`/r/${stored.id}/story`} className="btn-line">Replay the call <span className="ar" aria-hidden="true">→</span></Link>}
          {stored && <CopyLink path={`/r/${stored.id}`} />}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, note, hot }: { label: string; value: React.ReactNode; note: string; hot?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: 13, color: GREY }}>{label}</div>
      <div className="mono" style={{ fontWeight: 600, fontSize: 22 }}>{value}</div>
      <div style={{ fontSize: 13, color: hot ? "#FFB48A" : GREY }}>{note}</div>
    </div>
  );
}
