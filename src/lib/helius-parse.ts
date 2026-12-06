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
