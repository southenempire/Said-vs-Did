// The receipt's facts as short flags for the home page hero and share text.
// Facts only, never labels: each flag is a number read off the stored receipt.

import type { Receipt } from "./engine";
import { fmtPct } from "./format";

export type Flag = {
  text: string;
  note?: string;
  tone: "hot" | "loss" | "calm";
  /** Minutes from the post at which the flag becomes true, for the replay. */
  at: number;
};

type Facts = {
  wallets: number;
  insider: Pick<Receipt["insider"], "boughtBefore" | "hoursBeforeCall" | "entryVsCallPct" | "soldPct" | "firstSellAfterCallMin" | "swapsUsed">;
  follower: Pick<Receipt["follower"], "returnsPct" | "maxDrawdownPct">;
};

export const fmtMinutes = (min: number) => {
  const m = Math.round(min);
  if (m < 60) return `${Math.max(1, m)} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
};

export function receiptFlags(r: Facts): Flag[] {
  const i = r.insider;
  const f = r.follower;
  const flags: Flag[] = [];

  if (r.wallets === 0) {
    flags.push({ text: "No wallet on file yet", note: "showing what followers got", tone: "calm", at: 0 });
  } else if (i.boughtBefore && i.hoursBeforeCall != null) {
    const below = i.entryVsCallPct != null && i.entryVsCallPct < 0 ? `entry ${fmtPct(Math.abs(i.entryVsCallPct), false)} below call price` : undefined;
    flags.push({ text: `Bought ${fmtMinutes(i.hoursBeforeCall * 60)} before posting`, note: below, tone: "hot", at: -i.hoursBeforeCall * 60 });
  } else if (i.swapsUsed === 0) {
    flags.push({ text: "No trades of this token", note: "from their listed wallets", tone: "calm", at: 0 });
  } else {
    flags.push({ text: "No buy before the call", tone: "calm", at: 0 });
  }

  if (r.wallets > 0 && i.swapsUsed > 0) {
    const first = i.firstSellAfterCallMin;
    const note = first != null ? `first sell ${fmtMinutes(first)} after` : undefined;
    if (i.soldPct.h1 >= 1) flags.push({ text: `Sold ${Math.round(i.soldPct.h1)}% within the hour`, note, tone: "hot", at: first ?? 60 });
    else if (i.soldPct.h24 >= 1) flags.push({ text: `Sold ${Math.round(i.soldPct.h24)}% within 24h`, note, tone: "hot", at: first ?? 1440 });
    else if (i.boughtBefore) flags.push({ text: "Held through 24h", note: "no sells after the post", tone: "calm", at: 1440 });
  }

  const dd = f.maxDrawdownPct != null && f.maxDrawdownPct < -1 ? `worst drawdown ${fmtPct(f.maxDrawdownPct)}` : undefined;
  if (f.returnsPct.h24 != null) {
    flags.push({ text: `Followers ${fmtPct(f.returnsPct.h24)} at 24h`, note: dd, tone: f.returnsPct.h24 < 0 ? "loss" : "calm", at: 1440 });
  } else if (f.returnsPct.h1 != null) {
    flags.push({ text: `Followers ${fmtPct(f.returnsPct.h1)} at 1h`, note: dd, tone: f.returnsPct.h1 < 0 ? "loss" : "calm", at: 60 });
  }
  return flags;
}

/** The stamp across the card: the two facts that matter most, never a label. */
export function receiptStamp(r: Facts): string | null {
  const i = r.insider;
  if (i.boughtBefore && i.soldPct.h24 >= 1) return "Bought before · Sold after";
  const h24 = r.follower.returnsPct.h24;
  if (h24 != null && h24 <= -50) return `Followers ${fmtPct(h24)}`;
  return null;
}

/** Text for a post on X: the caller, the token and the flags, under 280 characters with the link. */
export function shareText(handle: string, symbol: string, flags: Flag[]): string {
  const lines = flags.filter((f) => f.text !== "No wallet on file yet").map((f) => f.text);
  return `@${handle} called $${symbol}.\n\n${lines.map((l) => `→ ${l}`).join("\n")}\n\nThe receipt:`;
}
