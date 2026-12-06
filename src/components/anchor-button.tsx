"use client";
import { useState, useSyncExternalStore } from "react";
import { NoWalletError, provider, wallet } from "@/lib/wallet-client";
import { WalletLinks } from "@/components/wallet-links";

export function AnchorButton({ id, anchored }: { id: string; anchored: string | null }) {
  const addr = useSyncExternalStore(wallet.subscribe, wallet.get, () => null);
  const [sig, setSig] = useState<string | null>(anchored);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const [links, setLinks] = useState<NoWalletError["links"]>([]);

  if (sig) {
    return (
      <a className="btn-line" href={`https://solscan.io/tx/${sig}`} target="_blank" rel="noreferrer">
        Anchored · <span className="mono">{sig.slice(0, 6)}…</span> on Solscan
      </a>
    );
  }

  async function anchor() {
    setState("busy");
    setMsg(null);
    setLinks([]);
    try {
      const from = addr ?? (await wallet.connect());
      const prep = (await (await fetch(`/api/anchor?id=${id}`)).json()) as { memo?: string; program?: string; blockhash?: string; anchored?: string; error?: string };
      if (prep.anchored) return setSig(prep.anchored);
      if (!prep.memo || !prep.blockhash || !prep.program) throw new Error(prep.error ?? "Could not prepare the memo");
      const { PublicKey, Transaction, TransactionInstruction } = await import("@solana/web3.js");
      const payer = new PublicKey(from);
      const tx = new Transaction({ feePayer: payer, recentBlockhash: prep.blockhash }).add(
        new TransactionInstruction({
          programId: new PublicKey(prep.program),
          keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
          data: new TextEncoder().encode(prep.memo) as unknown as Buffer,
        }),
      );
      const p = provider();
      if (!p) throw new Error("Wallet disconnected");
      const { signature } = await p.signAndSendTransaction(tx);
      setMsg("Sent. Waiting for confirmation…");
      const res = await fetch("/api/anchor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, signature }) });
      const out = (await res.json()) as { anchored?: string; error?: string };
      if (out.anchored) return setSig(out.anchored);
      throw new Error(out.error ?? "Not confirmed yet");
    } catch (e) {
      setState("error");
      setMsg((e as Error).message);
      if (e instanceof NoWalletError) setLinks(e.links);
      return;
    }
  }

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4 }}>
      <button type="button" className="cta lift" onClick={anchor} disabled={state === "busy"} title="Costs one Solana network fee (about 0.000005 SOL)">
        {state === "busy" ? "Publishing…" : addr ? "Publish receipt" : "Connect wallet and publish"}
      </button>
      {msg && <span role="status" style={{ fontSize: 13, color: state === "error" ? "var(--did)" : "var(--mute)", maxWidth: 260 }}>{msg}<WalletLinks links={links} /></span>}
    </span>
  );
}
