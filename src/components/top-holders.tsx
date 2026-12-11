import { getTopHolders } from "@/lib/coingecko";
import { preCallBuyersForMint } from "@/lib/db";
import { fmtUsd, short } from "@/lib/format";

// Who holds the token now, with the caller's own wallets and the wallets that
// bought in the 30 minutes before a call marked. Read live, so it is not part of
// the hashed receipt.
export async function TopHolders({ mint, symbol, wallets, pool, preBuyers = [] }: { mint: string; symbol: string; wallets: string[]; pool?: string | null; preBuyers?: string[] }) {
  const [top, saved] = await Promise.all([
    getTopHolders(mint).catch(() => null),
    preCallBuyersForMint(mint),
  ]);
  if (!top || !top.holders.length) return null;
  const own = new Set(wallets);
  const early = new Set([...preBuyers, ...saved]);
  // A pool's own account shows up as a buyer in some swaps: never flag it.
  const isPool = (h: { address: string; label: string | null }) => h.address === pool || /\b(LP|pool)\b/i.test(h.label ?? "");
  const tagOf = (h: { address: string; label: string | null }) => (isPool(h) ? null : own.has(h.address) ? "caller" : early.has(h.address) ? "pre-call" : null);
  const flagged = top.holders.filter((h) => tagOf(h));
  // The top 10, plus any flagged wallet further down the top 20.
  const rows = top.holders.filter((h, i) => i < 10 || tagOf(h));
  const flaggedPct = flagged.reduce((s, h) => s + h.percentage, 0);
  const updated = top.updatedAt ? Date.parse(top.updatedAt) : NaN;

  return (
    <section aria-labelledby="th-h" className="reveal panel">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
        <h2 id="th-h" className="h2">Who holds ${symbol} now</h2>
        <span style={{ fontSize: 13, color: "var(--mute)" }}>Largest holders{Number.isFinite(updated) ? ` · as of ${new Date(updated).toISOString().slice(0, 16).replace("T", " ")} UTC` : ""}</span>
      </div>
      <p style={{ margin: "0 0 12px", fontSize: 14, color: flagged.length ? "var(--did)" : "var(--mute)" }}>
        {flagged.length
          ? `${flagged.length} of the top ${top.holders.length} ${flagged.length > 1 ? "are wallets" : "is a wallet"} tied to the call, holding ${flaggedPct.toFixed(1)}% of supply.`
          : `None of the top ${top.holders.length} are the caller's listed wallets or wallets that bought just before a call.`}
      </p>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--mute)", fontSize: 12 }}>
              <th style={{ padding: "6px 4px", fontWeight: 500 }}>#</th>
              <th style={{ padding: "6px 4px", fontWeight: 500 }}>Wallet</th>
              <th style={{ padding: "6px 4px", fontWeight: 500, textAlign: "right" }}>Share</th>
              <th style={{ padding: "6px 4px", fontWeight: 500, textAlign: "right" }}>Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => {
              const t = tagOf(h);
              return (
                <tr key={h.address} style={{ borderTop: "1px solid var(--line, #e5e5e5)", background: t ? "color-mix(in srgb, var(--did) 8%, transparent)" : undefined }}>
                  <td style={{ padding: "8px 4px", color: "var(--mute)" }}>{h.rank}</td>
                  <td style={{ padding: "8px 4px" }}>
                    <a style={{ whiteSpace: "nowrap" }} href={`https://solscan.io/account/${h.address}`} target="_blank" rel="noreferrer" className="mono">{short(h.address)}</a>
                    {h.label ? <span style={{ marginLeft: 8, fontSize: 12, color: "var(--mute)" }}>{h.label}</span> : null}
                    {t ? <span style={{ display: "inline-block", marginLeft: 8, fontSize: 12, whiteSpace: "nowrap", padding: "1px 7px", borderRadius: 999, border: "1px solid var(--did)", color: "var(--did)" }}>{t === "caller" ? "caller's wallet" : "bought just before a call"}</span> : null}
                  </td>
                  <td style={{ padding: "8px 4px", textAlign: "right", whiteSpace: "nowrap" }}>{h.percentage.toFixed(2)}%</td>
                  <td style={{ padding: "8px 4px", textAlign: "right", whiteSpace: "nowrap" }}>{fmtUsd(h.valueUsd)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--mute)" }}>Holdings now, not at the call. Top holders from CoinGecko onchain data (Beta).</p>
    </section>
  );
}
