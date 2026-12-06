"use client";
import Link from "next/link";
import { useState } from "react";

type Kind = "own_post" | "bio" | "sns" | "tracker" | "other";
const KINDS: { k: Kind; label: string; hint: string }[] = [
  { k: "own_post", label: "Their own X post", hint: "A post by them showing the address. Checked automatically." },
  { k: "sns", label: "SNS (.sol) registry", hint: "We look up the wallet they registered to their X handle. No address needed." },
  { k: "bio", label: "Their bio or website", hint: "Link to the profile or page. A person reviews it." },
  { k: "tracker", label: "KOL tracker page", hint: "Kolscan, GMGN or Cielo page listing them. Shown as \"Listed by …\", never as owned." },
  { k: "other", label: "Other public source", hint: "An investigation or article. A person reviews it." },
];

export function AddWallet({ initialHandle }: { initialHandle: string }) {
  const [handle, setHandle] = useState(initialHandle);
  const [kind, setKind] = useState<Kind>("own_post");
  const [address, setAddress] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ ok: boolean; text: string; approved?: boolean } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setOut(null);
    const res = await fetch("/api/wallets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ handle, sourceKind: kind, address: kind === "sns" ? undefined : address.trim(), sourceUrl: kind === "sns" ? undefined : sourceUrl.trim(), note: note || undefined }),
    });
    const j = (await res.json().catch(() => ({}))) as { status?: string; message?: string; error?: string };
    setOut(res.ok ? { ok: true, text: j.message ?? "Saved.", approved: j.status === "approved" } : { ok: false, text: j.error ?? "Could not save that." });
    setBusy(false);
  }

  const h = handle.replace(/^@/, "").trim();
  return (
    <form onSubmit={submit} className="panel" style={{ display: "grid", gap: 16, border: "2px solid var(--ink)", boxShadow: "6px 6px 0 var(--ink)" }}>
      <label style={{ display: "grid", gap: 6, fontSize: 14 }}>X handle
        <input className="field mono" required value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@handle" />
      </label>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8 }}>
        <legend style={{ fontSize: 14, marginBottom: 6 }}>Where is the wallet shown?</legend>
        {KINDS.map((o) => (
          <label key={o.k} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 12px", border: `1px solid ${kind === o.k ? "var(--ink)" : "var(--line)"}`, borderRadius: 10, cursor: "pointer" }}>
            <input type="radio" name="kind" checked={kind === o.k} onChange={() => setKind(o.k)} style={{ marginTop: 4 }} />
            <span><b style={{ fontWeight: 600 }}>{o.label}</b><br /><span style={{ fontSize: 13, color: "var(--mute)" }}>{o.hint}</span></span>
          </label>
        ))}
      </fieldset>
      {kind !== "sns" && (
        <>
          <label style={{ display: "grid", gap: 6, fontSize: 14 }}>Wallet address
            <input className="field mono" required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Solana wallet address" />
          </label>
          <label style={{ display: "grid", gap: 6, fontSize: 14 }}>Link to the source
            <input className="field mono" type="url" required value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder={kind === "own_post" ? "https://x.com/handle/status/…" : kind === "tracker" ? "https://kolscan.io/account/…" : "https://…"} />
          </label>
          <label style={{ display: "grid", gap: 6, fontSize: 14 }}>Note (optional)
            <input className="field" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </label>
        </>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <button className="cta lift" disabled={busy} style={{ minHeight: 52, padding: "0 24px", fontSize: 16 }}>{busy ? "Checking…" : kind === "sns" ? "Look up SNS" : "Submit wallet"}</button>
        {out && (
          <span role={out.ok ? "status" : "alert"} style={{ fontSize: 14, color: out.ok ? "var(--ink)" : "var(--did)" }}>
            {out.text}{out.approved && h ? <> <Link href={`/scorecards/${h.toLowerCase()}`}>Open the scorecard</Link></> : null}
          </span>
        )}
      </div>
      <p style={{ margin: 0, fontSize: 13, color: "var(--mute)" }}>We never guess who owns a wallet. Verified means they showed it themselves; listed means a public tracker lists it for them. Suspected wallets are found from trades and never added here.</p>
    </form>
  );
}
