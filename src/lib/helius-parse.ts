import type { Swap } from "./engine";

// Pure parsing of Helius enhanced transactions, kept apart from the fetch so it can be tested.

export type HeliusTx = {
  signature: string;
  timestamp: number; // unix seconds
  feePayer: string;
  transactionError: unknown;
  type?: string;
  tokenTransfers: { fromUserAccount: string | null; toUserAccount: string | null; tokenAmount: number; mint: string }[];
  nativeTransfers?: { fromUserAccount: string | null; toUserAccount: string | null; amount: number }[];
};

/**
 * One Swap per transaction where the wallet's balance of `mint` changed and something
 * else went the other way (SOL or another token), so plain transfers never count.
 * Helius labels some DEX buys TRANSFER (seen 6 Dec 2026), so the type is not trusted.
 * Net in = buy, net out = sell. priceUsd is left at 0: the receipt prices each swap
 * from CoinGecko minute candles, so prices from both sources share one scale.
 */
export function swapsFromHelius(txs: HeliusTx[], wallet: string, mint: string): Swap[] {
  const out: Swap[] = [];
  for (const tx of txs) {
    if (tx.transactionError) continue;
    let net = 0;
    for (const t of tx.tokenTransfers ?? []) {
      if (t.mint !== mint) continue;
      if (t.toUserAccount === wallet) net += t.tokenAmount;
      if (t.fromUserAccount === wallet) net -= t.tokenAmount;
    }
    if (Math.abs(net) < 1e-12) continue;
    let otherIn = 0, otherOut = 0;
    for (const t of tx.tokenTransfers ?? []) {
      if (t.mint === mint) continue;
      if (t.toUserAccount === wallet) otherIn += t.tokenAmount;
      if (t.fromUserAccount === wallet) otherOut += t.tokenAmount;
    }
    for (const t of tx.nativeTransfers ?? []) {
      if (t.toUserAccount === wallet) otherIn += t.amount;
      if (t.fromUserAccount === wallet) otherOut += t.amount;
    }
    if (net > 0 ? otherOut <= 0 : otherIn <= 0) continue; // a transfer, not a trade
    out.push({
      signature: tx.signature,
      wallet,
      side: net > 0 ? "buy" : "sell",
      tokenAmount: Math.abs(net),
      priceUsd: 0,
      ts: tx.timestamp * 1000,
      source: "helius",
    });
  }
  return out;
}

/**
 * Buys of `mint` by anyone, from a page of the mint's own history. The buyer is any
 * account whose balance of the mint went up in a transaction where the fee payer did
 * not sell it (in a sell, the account that goes up is the pool). The receiver is used
 * rather than the fee payer, because bundled buys often deliver to other wallets.
 * Pool and vault accounts, which receive in many transactions, are dropped by the
 * caller (dropFrequentReceivers).
 */
export function buysFromHelius(txs: HeliusTx[], mint: string): { wallet: string; tx: string; ts: number; tokenAmount: number }[] {
  const out: { wallet: string; tx: string; ts: number; tokenAmount: number }[] = [];
  for (const tx of txs) {
    if (tx.transactionError) continue;
    const net = new Map<string, number>();
    for (const t of tx.tokenTransfers ?? []) {
      if (t.mint !== mint) continue;
      if (t.toUserAccount) net.set(t.toUserAccount, (net.get(t.toUserAccount) ?? 0) + t.tokenAmount);
      if (t.fromUserAccount) net.set(t.fromUserAccount, (net.get(t.fromUserAccount) ?? 0) - t.tokenAmount);
    }
    if ((net.get(tx.feePayer) ?? 0) < 0) continue; // the fee payer sold: the receiver is the pool
    for (const [wallet, amt] of net) if (amt > 1e-12) out.push({ wallet, tx: tx.signature, ts: tx.timestamp * 1000, tokenAmount: amt });
  }
  return out;
}

/** Drops accounts that receive in a large share of transactions: pools and vaults, not traders. */
export function dropFrequentReceivers<T extends { wallet: string; tx: string }>(buys: T[], share = 0.2): T[] {
  const txs = new Set(buys.map((b) => b.tx)).size;
  if (txs < 10) return buys;
  const per = new Map<string, Set<string>>();
  for (const b of buys) per.set(b.wallet, (per.get(b.wallet) ?? new Set()).add(b.tx));
  return buys.filter((b) => (per.get(b.wallet)?.size ?? 0) / txs <= share);
}
