"use client";
// Injected Solana wallets (Phantom, Solflare, Backpack) through their common provider
// API, so the site needs no wallet-adapter bundle. One shared store for the header
// button and the anchor button.
import type { Transaction } from "@solana/web3.js";

type Provider = {
  publicKey: { toString(): string } | null;
  connect(opts?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: { toString(): string } }>;
  disconnect(): Promise<void>;
  signAndSendTransaction(tx: Transaction): Promise<{ signature: string }>;
};

type W = Window & { phantom?: { solana?: Provider }; solflare?: Provider; backpack?: { solana?: Provider }; solana?: Provider };

export function provider(): Provider | null {
  if (typeof window === "undefined") return null;
  const w = window as W;
  return w.phantom?.solana ?? w.solflare ?? w.backpack?.solana ?? w.solana ?? null;
}

let address: string | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const wallet = {
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  get: () => address,
  async connect(): Promise<string> {
    const p = provider();
    if (!p) throw new Error("No Solana wallet found. Install Phantom, Solflare or Backpack.");
    const r = await p.connect();
    address = r.publicKey.toString();
    emit();
    return address;
  },
  /** Reconnects silently if the user already trusted this site; never opens a prompt. */
  async restore() {
    const p = provider();
    if (!p || address) return;
    try {
      const r = await p.connect({ onlyIfTrusted: true });
      address = r.publicKey.toString();
      emit();
    } catch {
      /* not trusted yet: stay disconnected */
    }
  },
  async disconnect() {
    await provider()?.disconnect().catch(() => {});
    address = null;
    emit();
  },
};
