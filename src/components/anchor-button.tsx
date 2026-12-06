"use client";
import { useState, useSyncExternalStore } from "react";
import { provider, wallet } from "@/lib/wallet-client";

export function AnchorButton({ id, anchored }: { id: string; anchored: string | null }) {
  const addr = useSyncExternalStore(wallet.subscribe, wallet.get, () => null);
  const [sig, setSig] = useState<string | null>(anchored);
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);

  if (sig) {
    return (
      <p style={{ margin: 0 }}>
        Anchored in Solana transaction{" "}
        <a className="mono" href={`https://solscan.io/tx/${sig}`} target="_blank" rel="noreferrer">{sig.slice(0, 8)}…{sig.slice(-6)}</a>.
      </p>
    );
  }

  async function anchor() {
    setState("busy");
    setMsg(null);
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
      return;
    }
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
      <button type="button" className="btn lift" onClick={anchor} disabled={state === "busy"}>
        {state === "busy" ? "Anchoring…" : addr ? "Anchor with my wallet" : "Connect wallet and anchor"}
      </button>
      <span role="status" style={{ fontSize: 14, color: state === "error" ? "var(--did)" : "var(--mute)" }}>
        {msg ?? "Costs one Solana network fee (about 0.000005 SOL)."}
      </span>
    </div>
  );
}
