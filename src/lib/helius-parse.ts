import type { Swap } from "./engine";

// Pure parsing of Helius enhanced transactions, kept apart from the fetch so it can be tested.

export type HeliusTx = {
  signature: string;
  timestamp: number; // unix seconds
  feePayer: string;
  transactionError: unknown;
  tokenTransfers: { fromUserAccount: string | null; toUserAccount: string | null; tokenAmount: number; mint: string }[];
};

/**
 * One Swap per transaction where the wallet's balance of `mint` changed.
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
