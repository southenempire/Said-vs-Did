"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { NoWalletError, wallet } from "@/lib/wallet-client";
import { WalletLinks } from "@/components/wallet-links";

// Header wallet button, as in the design: outlined "Connect wallet", then a filled
// pill with the short address once connected (click again to disconnect).
export function ConnectWallet() {
  const addr = useSyncExternalStore(wallet.subscribe, wallet.get, () => null);
  const [err, setErr] = useState<string | null>(null);
  const [links, setLinks] = useState<NoWalletError["links"]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void wallet.restore(); }, []);
  useEffect(() => {
    if (!err || links.length) return; // keep the wallet links up until the next click
    const t = setTimeout(() => setErr(null), 6000);
    return () => clearTimeout(t);
  }, [err, links]);
  const onClick = async () => {
    setErr(null);
    setLinks([]);
    setBusy(true);
    try {
      if (addr) await wallet.disconnect();
      else await wallet.connect();
    } catch (e) {
      setErr((e as Error).message);
      if (e instanceof NoWalletError) setLinks(e.links);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span style={{ position: "relative", display: "inline-flex", marginLeft: 8 }}>
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-label={addr ? `Wallet ${addr} connected. Disconnect` : "Connect a Solana wallet"}
        style={{
          minHeight: 44, padding: "0 16px", borderRadius: 10, border: "1px solid var(--ink)", cursor: "pointer",
          background: addr ? "var(--inv)" : "var(--surface)", color: addr ? "var(--inv-ink)" : "var(--ink)",
          font: addr ? "600 15px var(--font-mono-jb), monospace" : "600 15px var(--font-inter), sans-serif",
        }}
      >
        {busy ? "Connecting…" : addr ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : <>Connect<span className="cw-long"> wallet</span></>}
      </button>
      {err && (
        <span role="alert" style={{ position: "absolute", top: "calc(100% + 8px)", right: 0, width: 260, padding: "10px 12px", borderRadius: 10, background: "var(--inv)", color: "var(--inv-ink)", fontSize: 13, zIndex: 30 }}>
          {err}
          <WalletLinks links={links} />
        </span>
      )}
    </span>
  );
}
