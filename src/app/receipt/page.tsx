import { Suspense } from "react";
import Link from "next/link";
import { computeReceipt, type ReceiptBundle } from "@/lib/receipt";
import { findInfluencer } from "@/data/influencers";
import { fmtUsd, fmtPct, fmtAmount, fmtRel, short } from "@/lib/format";
import { ReceiptChart } from "@/components/receipt-chart";

export default function ReceiptPage({ searchParams }: PageProps<"/receipt">) {
  return (
    <main style={{ maxWidth: 1180, margin: "0 auto", padding: "40px max(5vw,16px) 64px" }}>
      <Suspense fallback={<Loading />}>
        <ReceiptView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function Loading() {
  return (
    <div className="card" style={{ padding: 32 }}>
      <p className="display" style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Reading the chain…</p>
      <p style={{ color: "var(--mute)", margin: "6px 0 0" }}>Pulling pool candles and trades from CoinGecko and wallet swaps from Helius.</p>
    </div>
  );
}

async function ReceiptView({ searchParams }: { searchParams: PageProps<"/receipt">["searchParams"] }) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const mint = one("mint");
  const T = Date.parse(one("t"));
  const handle = one("h") || null;
  const postUrl = one("u") || null;
  const wallets = one("w").split(",").filter(Boolean);
  if (!mint || Number.isNaN(T) || !wallets.length) {
    return <Problem text="This receipt link is missing the token, the call time or the wallets." />;
  }
  let b: ReceiptBundle;
  try {
    b = await computeReceipt({ mint, calledAt: T, wallets });
  } catch (e) {
    return <Problem text={`We couldn't build this receipt: ${(e as Error).message.replace(/CG-[A-Za-z0-9]+/g, "CG-***")}`} />;
  }
  const ogQs = new URLSearchParams({ mint, t: new Date(T).toISOString(), w: wallets.join(",") });
  if (handle) ogQs.set("h", handle);
  return <ReceiptBody b={b} handle={handle} postUrl={postUrl} ogUrl={`/api/og?${ogQs}`} />;
}

function Problem({ text }: { text: string }) {
  return (
    <div className="card" style={{ padding: 32 }}>
      <p style={{ margin: 0 }}>{text}</p>
      <Link href="/" className="btn-ghost" style={{ marginTop: 16 }}>Check another call</Link>
    </div>
  );
}

function ReceiptBody({ b, handle, postUrl, ogUrl }: { b: ReceiptBundle; handle: string | null; postUrl: string | null; ogUrl: string }) {
  const r = b.receipt;
  const i = r.insider;
  const f = r.follower;
  const inf = findInfluencer(handle);
  const verdictWords = r.verdict.split(" ");
  const when = new Date(b.calledAt).toUTCString().replace("GMT", "UTC");
  const followerRows: { label: string; v: number | null }[] = [
    { label: "1 hour", v: f.returnsPct.h1 },
    { label: "24 hours", v: f.returnsPct.h24 },
    { label: "7 days", v: f.returnsPct.d7 },
    { label: "Now", v: f.returnsPct.now },
    { label: "Worst drawdown", v: f.maxDrawdownPct },
  ];
  const maxAbs = Math.max(1, ...followerRows.map((x) => Math.abs(x.v ?? 0)));
  const nearby = b.swaps.filter((s) => s.ts >= b.calledAt - 7 * 864e5 && s.ts <= b.calledAt + 7 * 864e5).slice(-40);

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "stretch" }}>
        <section aria-label="The call" className="rise card" style={{ flex: "1 1 380px", padding: 24 }}>
          <div style={{ fontSize: 13, color: "var(--mute)", marginBottom: 8 }}>What they said</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div aria-hidden="true" className="display" style={{ width: 44, height: 44, borderRadius: 999, background: "var(--soft)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
              {(handle ?? b.token.symbol).slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div style={{ fontWeight: 600 }}>{handle ? `@${handle}` : "Unknown caller"}</div>
              <div style={{ fontSize: 13, color: "var(--mute)" }}>{when}</div>
            </div>
          </div>
          <p style={{ margin: "16px 0 0", fontSize: 17 }}>
            Called <strong>${b.token.symbol}</strong> ({b.token.name}).{" "}
            {postUrl && <a href={postUrl} target="_blank" rel="noreferrer">Open the post</a>}
          </p>
          <div className="mono" style={{ marginTop: 16, fontSize: 13, color: "var(--mute)" }}>
            Mint {short(b.token.address)} · pool {b.pool?.name} · {postUrl?.includes("x.com") ? "time from post ID" : "time as entered"}
          </div>
        </section>
        <section aria-label="Verdict" className="rise" style={{ ["--d" as string]: ".1s", flex: "1.4 1 480px", padding: 28, borderRadius: 14, background: "var(--inv)", color: "#fff", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 24 }}>
          <div>
            <div style={{ fontSize: 13, color: "#BDBDBD" }}>What their wallets did</div>
            <h1 className="display" style={{ margin: "8px 0 0", fontSize: 36, lineHeight: 1.1, fontWeight: 700, textWrap: "balance" }}>
              {verdictWords.map((w, k) => (
                <span key={k}><span className="w"><span style={{ ["--d" as string]: `${0.25 + k * 0.045}s` }}>{w}</span></span> </span>
              ))}
            </h1>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 16 }}>
            <Stat label="Their avg entry" value={fmtUsd(i.avgEntryUsd)} note={i.entryVsCallPct != null ? `${fmtPct(Math.abs(i.entryVsCallPct), false)} ${i.entryVsCallPct < 0 ? "below" : "above"} call price` : "No buy before the call"} hot={i.entryVsCallPct != null && i.entryVsCallPct < 0} />
            <Stat label="Price at call" value={fmtUsd(r.callPriceUsd)} note="last close before the post" />
            <Stat label="Held at call" value={fmtAmount(i.positionAtCall)} note={`${b.wallets.length} wallet${b.wallets.length > 1 ? "s" : ""}`} />
          </div>
        </section>
      </div>

      <section aria-labelledby="chart-h" className="rise card" style={{ ["--d" as string]: ".2s", marginTop: 24, padding: 24 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
          <h2 id="chart-h" className="display" style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>${b.token.symbol} · {b.pool?.name}</h2>
          <div style={{ display: "flex", gap: 14, fontSize: 13, color: "var(--mute)" }}>
            <span><Dot c="var(--said)" /> Their buy</span>
            <span><Dot c="var(--did)" /> Their sell</span>
            <span><span style={{ display: "inline-block", width: 14, borderTop: "2px dashed var(--ink)", verticalAlign: "middle" }} /> Post time</span>
          </div>
        </div>
        <ReceiptChart chart={b.chart} swaps={b.swaps} calledAt={b.calledAt} />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--mute)" }}>
          <span>{b.coverage.heliusComplete ? "Full wallet history in window" : "Busy wallet: history read up to 2,000 transactions"}</span>
          <span>Data by CoinGecko · onchain pool trades and OHLCV</span>
        </div>
      </section>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 24 }}>
        <section aria-labelledby="fol-h" className="reveal card" style={{ flex: "1 1 380px", padding: 24 }}>
          <h2 id="fol-h" className="display" style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 700 }}>If you bought on the call</h2>
          <p style={{ margin: "0 0 14px", fontSize: 14, color: "var(--mute)" }}>Entry at the close of the first minute after the post: {fmtUsd(f.entryUsd)}</p>
          {followerRows.map((x, k) => {
            const c = x.v == null ? "var(--mute)" : x.v < 0 ? "var(--did)" : "var(--said)";
            return (
              <div key={x.label} style={{ display: "grid", gridTemplateColumns: "120px 1fr 80px", gap: 12, alignItems: "center", padding: "8px 0" }}>
                <span style={{ fontSize: 15 }}>{x.label}</span>
                <div style={{ height: 14, background: "var(--soft)", borderRadius: 4, overflow: "hidden" }}>
                  <div className="grow" style={{ ["--d" as string]: `${0.2 + k * 0.1}s`, height: "100%", width: `${(Math.abs(x.v ?? 0) / maxAbs) * 100}%`, background: c }} />
                </div>
                <span className="mono" style={{ fontWeight: 600, fontSize: 15, textAlign: "right", color: c }}>{x.v == null ? "pending" : fmtPct(x.v)}</span>
              </div>
            );
          })}
        </section>
        <section aria-labelledby="tr-h" className="reveal card" style={{ flex: "1.3 1 480px", padding: 24 }}>
          <h2 id="tr-h" className="display" style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 700 }}>Wallet trades around the call</h2>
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
                      <td className="mono" style={{ padding: "9px 4px" }}>{short(s.wallet)}</td>
                      <td style={{ padding: "9px 4px" }}><a href={`https://solscan.io/tx/${s.signature}`} target="_blank" rel="noreferrer" className="mono">{short(s.signature)}</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--mute)" }}>
            {inf ? <>Wallets linked by: {inf.wallets.map((w, k) => <a key={k} href={w.sourceUrl}>{w.source}</a>)}</> : "Wallets as entered for this receipt."}
          </p>
        </section>
      </div>

      <section aria-labelledby="sh-h" className="reveal card" style={{ marginTop: 24, padding: 24, display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ flex: "1 1 420px" }}>
          <h2 id="sh-h" className="display" style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Share this receipt</h2>
          <p style={{ margin: "4px 0 0", fontSize: 15, color: "var(--mute)" }}>A 1200×630 card for X with what they said and what their wallets did.</p>
        </div>
        <a href={ogUrl} target="_blank" rel="noreferrer" className="btn lift">Share card <span className="ar" aria-hidden="true">→</span></a>
      </section>
    </>
  );
}

function Stat({ label, value, note, hot }: { label: string; value: string; note: string; hot?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: 13, color: "#BDBDBD" }}>{label}</div>
      <div className="mono" style={{ fontWeight: 600, fontSize: 22 }}>{value}</div>
      <div style={{ fontSize: 13, color: hot ? "#FFB48A" : "#BDBDBD" }}>{note}</div>
    </div>
  );
}
function Dot({ c }: { c: string }) {
  return <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 99, background: c, verticalAlign: "middle", marginRight: 6 }} />;
}
