"use client";
import { useState } from "react";

export function ReportWallet({ wallets }: { wallets: string[] }) {
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState(wallets[0] ?? "");
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  if (!open) return <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>Report wrong wallet</button>;
  if (state === "done") return <p role="status" style={{ margin: 0 }}>Thanks. A person reviews every report before a wallet is marked disputed.</p>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    const res = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, reason, evidenceUrl: evidence || null }) });
    const out = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok) setState("done");
    else { setState("error"); setMsg(out.error ?? "Could not send the report"); }
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 10, maxWidth: 560 }}>
      <label style={{ display: "grid", gap: 4, fontSize: 14 }}>Wallet
        <select className="field" value={address} onChange={(e) => setAddress(e.target.value)}>
          {wallets.map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: 14 }}>What is wrong
        <textarea className="field" required minLength={5} maxLength={1000} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} style={{ padding: 12 }} />
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: 14 }}>Link to evidence (optional)
        <input className="field" type="url" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
      </label>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button className="btn" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Send report"}</button>
        {state === "error" && <span role="alert" style={{ color: "var(--did)", fontSize: 14 }}>{msg}</span>}
      </div>
    </form>
  );
}
