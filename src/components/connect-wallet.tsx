"use client";
import { useState, useSyncExternalStore } from "react";
import { wallet } from "@/lib/wallet-client";

export function ConnectWallet() {
  const addr = useSyncExternalStore(wallet.subscribe, wallet.get, () => null);
  const [err, setErr] = useState<string | null>(null);
  const onClick = async () => {
    setErr(null);
    try {
      if (addr) await wallet.disconnect();
      else await wallet.connect();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="lift"
      title={err ?? (addr ? "Disconnect" : "Connect a Solana wallet to anchor receipts")}
      style={{ minHeight: 44, padding: "0 14px", marginLeft: 6, borderRadius: 10, border: "1px solid var(--ink)", background: addr ? "var(--surface)" : "var(--inv)", color: addr ? "var(--ink)" : "var(--inv-ink)", fontWeight: 600, cursor: "pointer" }}
    >
      {err ? "No wallet found" : addr ? <span className="mono">{addr.slice(0, 4)}…{addr.slice(-4)}</span> : "Connect wallet"}
    </button>
  );
}
