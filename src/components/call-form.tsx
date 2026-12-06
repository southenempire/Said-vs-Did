"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";

type Ingest = {
  handle: string | null; calledAt: string | null; postUrl: string | null; text: string;
  tokens: { mint: string; symbol: string; name: string }[]; cashtags: string[]; needs: string[];
  candidates?: Candidate[];
  knownWallets?: string[]; error?: string;
};

type Candidate = { mint: string; symbol: string; name: string; listed: boolean; poolName: string; reserveUsd: number; volume24hUsd: number };

const usd = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`;

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function CallForm() {
  const router = useRouter();
  const [tab, setTab] = useState<"post" | "ca">("post");
  const [url, setUrl] = useState("");
  const [mint, setMint] = useState("");
  const [handle, setHandle] = useState("");
  const [when, setWhen] = useState("");
  const [wallets, setWallets] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ingest, setIngest] = useState<Ingest | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let r = ingest;
      if (!r) {
        const body = tab === "post" ? { url } : { mint: mint.trim(), handle, calledAt: when ? new Date(when).toISOString() : undefined };
        const res = await fetch("/api/ingest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        r = (await res.json()) as Ingest;
        if (!res.ok) throw new Error(r.error ?? "Could not read that call");
        setIngest(r);
        // Only a $TICKER in the post: show the matches and let the user confirm one.
        if (!r.tokens.length && r.candidates?.length) {
          setPicked(r.candidates[0].mint);
          setBusy(false);
          return;
        }
      }
      const token = r.tokens[0]?.mint ?? picked ?? (BASE58.test(mint.trim()) ? mint.trim() : null);
      const ws = [...new Set([...(r.knownWallets ?? []), ...wallets.split(/[\s,]+/).filter((w) => BASE58.test(w))])];
      if (!r.calledAt) throw new Error("We could not read the post time. Use the contract address tab and enter the time.");
      if (!token) throw new Error(r.cashtags.length ? `The post only names ${r.cashtags.map((c) => "$" + c).join(", ")}. We found no Solana token with that ticker. Paste the token's contract address.` : "No Solana token found in the post. Paste the contract address.");
      if (!ws.length) {
        setBusy(false);
        setError(`No sourced wallets for @${r.handle ?? "this account"} yet.`);
        return;
      }
      const qs = new URLSearchParams({ mint: token, t: r.calledAt, w: ws.join(",") });
      if (r.handle) qs.set("h", r.handle);
      if (r.postUrl) qs.set("u", r.postUrl);
      if (r.text) qs.set("x", r.text.slice(0, 280));
      router.push(`/receipt?${qs}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const tabStyle = (on: boolean): React.CSSProperties => ({
    minHeight: 44, padding: "0 14px", borderRadius: 8, cursor: "pointer", fontSize: 14,
    border: `1px solid ${on ? "var(--ink)" : "var(--line)"}`, background: on ? "var(--inv)" : "var(--surface)",
    color: on ? "var(--inv-ink)" : "var(--ink)", fontWeight: on ? 600 : 500,
  });
  const needWallets = error?.startsWith("No sourced wallets");

  return (
    <form onSubmit={submit} className="rise" style={{ ["--d" as string]: ".25s", marginTop: 36, border: "2px solid var(--ink)", borderRadius: 16, padding: 18, background: "var(--surface)", boxShadow: "6px 6px 0 var(--ink)" }}>
      <div role="tablist" aria-label="Input type" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
        <button type="button" role="tab" aria-selected={tab === "post"} onClick={() => { setTab("post"); setIngest(null); setPicked(null); }} style={tabStyle(tab === "post")}>X or Telegram post</button>
        <button type="button" role="tab" aria-selected={tab === "ca"} onClick={() => { setTab("ca"); setIngest(null); setPicked(null); }} style={tabStyle(tab === "ca")}>Contract address + handle</button>
      </div>
      <div key={tab} className="rise" style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {tab === "post" ? (
          <>
            <label htmlFor="post" className="sr-only">Post link</label>
            <input id="post" className="field mono" type="url" required placeholder="https://x.com/handle/status/…" value={url} onChange={(e) => { setUrl(e.target.value); setIngest(null); setPicked(null); }} style={{ flex: "999 1 420px", minHeight: 56 }} />
          </>
        ) : (
          <>
            <label htmlFor="ca" className="sr-only">Token contract address</label>
            <input id="ca" className="field mono" required placeholder="Token mint, e.g. 7xKX…pump" value={mint} onChange={(e) => { setMint(e.target.value); setIngest(null); }} style={{ flex: "3 1 320px", minHeight: 56 }} />
            <label htmlFor="handle" className="sr-only">Influencer handle</label>
            <input id="handle" className="field mono" placeholder="@handle" value={handle} onChange={(e) => { setHandle(e.target.value); setIngest(null); }} style={{ flex: "1 1 160px", minHeight: 56 }} />
            <label htmlFor="when" className="sr-only">Call time</label>
            <input id="when" className="field" type="datetime-local" required value={when} onChange={(e) => { setWhen(e.target.value); setIngest(null); }} style={{ flex: "1 1 200px", minHeight: 56 }} />
          </>
        )}
        <button type="submit" className="cta lift" disabled={busy} style={{ flex: "0 0 auto", minHeight: 56, fontSize: 17, whiteSpace: "nowrap", padding: "0 26px" }}>{busy ? "Reading the chain…" : <>Get the receipt <span className="ar" aria-hidden="true">→</span></>}</button>
      </div>
      {ingest && !ingest.tokens.length && !!ingest.candidates?.length && (
        <fieldset className="rise" style={{ marginTop: 14, border: "1px solid var(--line)", borderRadius: 12, padding: "12px 14px" }}>
          <legend style={{ fontSize: 14, padding: "0 6px" }}>The post names ${ingest.cashtags.join(", $")}. Which token is it?</legend>
          <div style={{ display: "grid", gap: 6 }}>
            {ingest.candidates.map((c, i) => (
              <label key={c.mint} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 10px", borderRadius: 8, cursor: "pointer", background: picked === c.mint ? "var(--soft, rgba(0,0,0,.04))" : "transparent" }}>
                <input type="radio" name="cand" checked={picked === c.mint} onChange={() => setPicked(c.mint)} />
                <span style={{ fontWeight: 600 }}>${c.symbol}</span>
                <span style={{ color: "var(--mute)", fontSize: 14 }}>{c.name}{c.listed ? " · listed on CoinGecko" : ""}{i === 0 ? " · best match" : ""}</span>
                <span className="mono" style={{ marginLeft: "auto", fontSize: 13, color: "var(--mute)" }}>{c.mint.slice(0, 4)}…{c.mint.slice(-4)} · vol 24h {usd(c.volume24hUsd)} · liq {usd(c.reserveUsd)}</span>
              </label>
            ))}
          </div>
          <p style={{ margin: "8px 2px 0", fontSize: 13, color: "var(--mute)" }}>Matches from CoinGecko pool search, ranked by listing and 24h volume. Pools created after the post are left out. Press Get the receipt to continue.</p>
        </fieldset>
      )}
      {needWallets && ingest?.handle && (
        <p style={{ margin: "12px 2px 0", fontSize: 14 }}>
          Know a wallet @{ingest.handle} showed publicly? <Link href={`/wallets/add?h=${encodeURIComponent(ingest.handle)}`}>Add it with its source</Link>, or paste it below to check this call once.
        </p>
      )}
      {(needWallets || wallets) && (
        <div style={{ marginTop: 12 }}>
          <label htmlFor="wallets" style={{ fontSize: 14, color: "var(--mute)" }}>Their wallets (comma separated)</label>
          <input id="wallets" className="field mono" value={wallets} onChange={(e) => setWallets(e.target.value)} placeholder="Wallet address" style={{ width: "100%", marginTop: 6, boxSizing: "border-box" }} />
        </div>
      )}
      {error && <p role="alert" style={{ margin: "12px 2px 0", fontSize: 14, color: "var(--did)" }}>{error}</p>}
      <p style={{ margin: "12px 2px 0", fontSize: 14, color: "var(--mute)" }}>Post time comes from the X post ID, so no X login is needed. A $CASHTAG alone shows you the matching tokens to pick from; we never pick silently.</p>
    </form>
  );
}
