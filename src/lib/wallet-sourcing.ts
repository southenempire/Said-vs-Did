import "server-only";
import { PublicKey } from "@solana/web3.js";
import { addSourcedWallet, saveSubmission, type SourceKind } from "./db";
import { parsePostUrl, textFromOembedHtml } from "./ingest";
import { snsWalletForHandle } from "./sns";

export const TRACKER_HOSTS: Record<string, string> = {
  "kolscan.io": "Kolscan",
  "gmgn.ai": "GMGN",
  "app.cielo.finance": "Cielo",
  "cielo.finance": "Cielo",
  "solscan.io": "Solscan",
};

export function isWallet(a: string): boolean {
  try {
    return PublicKey.isOnCurve(new PublicKey(a).toBytes());
  } catch {
    return false;
  }
}

export type SubmitResult = { status: "approved" | "pending" | "none"; tier?: "verified" | "listed"; message: string; address?: string };

/**
 * Checks a wallet submission. Approved straight away only when a machine can see the
 * influencer's own claim: an X post by that handle containing the address, or the
 * SNS X-handle registry. Everything else waits for a person to review it.
 */
export async function submitWallet(input: { handle: string; address?: string; sourceKind: SourceKind; sourceUrl?: string; note?: string | null }): Promise<SubmitResult> {
  const handle = input.handle.replace(/^@/, "").trim();
  const note = input.note?.slice(0, 500) || null;

  if (input.sourceKind === "sns") {
    const hit = await snsWalletForHandle([handle, handle.toLowerCase()]);
    if (!hit) return { status: "none", message: `@${handle} has no wallet in the SNS X-handle registry.` };
    if (input.address && input.address !== hit.wallet) return { status: "none", message: `SNS lists a different wallet for @${handle}: ${hit.wallet}.` };
    const sourceUrl = `https://solscan.io/account/${hit.registry}`;
    await addSourcedWallet({ handle, address: hit.wallet, source: "SNS X-handle registry", sourceUrl, tier: "verified" });
    await saveSubmission({ handle, address: hit.wallet, sourceKind: "sns", sourceUrl, note, status: "approved", checkResult: "sns registry match" });
    return { status: "approved", tier: "verified", address: hit.wallet, message: `Found in SNS: @${hit.handle} registered ${hit.wallet}. Added as verified.` };
  }

  const address = input.address?.trim() ?? "";
  if (!isWallet(address)) throw new SubmitError("That is not a Solana wallet address.");
  let url: URL;
  try {
    url = new URL(input.sourceUrl ?? "");
    if (url.protocol !== "https:") throw new Error();
  } catch {
    throw new SubmitError("Add an https link to where the wallet is shown.");
  }
  const sourceUrl = url.toString();
  const host = url.hostname.replace(/^www\./, "");

  if (input.sourceKind === "own_post") {
    const link = parsePostUrl(sourceUrl);
    if (!link || link.kind !== "x") throw new SubmitError("Use the link of an X post.");
    if (link.handle !== handle.toLowerCase()) throw new SubmitError(`That post is by @${link.handle}, not @${handle}.`);
    const text = await oembedText(link.url);
    if (text && text.includes(address)) {
      await addSourcedWallet({ handle, address, source: "Their own post", sourceUrl: link.url, tier: "verified" });
      await saveSubmission({ handle, address, sourceKind: "own_post", sourceUrl: link.url, note, status: "approved", checkResult: "address found in post text" });
      return { status: "approved", tier: "verified", address, message: "The post shows this wallet. Added as verified." };
    }
    await saveSubmission({ handle, address, sourceKind: "own_post", sourceUrl: link.url, note, status: "pending", checkResult: text ? "address not in post text (maybe in an image)" : "post text unavailable" });
    return { status: "pending", message: "We could not see the address in the post text, so a person will review it." };
  }

  if (input.sourceKind === "tracker") {
    const site = TRACKER_HOSTS[host];
    if (!site) throw new SubmitError(`Use a page on ${Object.keys(TRACKER_HOSTS).join(", ")}.`);
    await saveSubmission({ handle, address, sourceKind: "tracker", sourceUrl, note, status: "pending", checkResult: `tracker ${site}${sourceUrl.includes(address) ? ", address in url" : ""}` });
    return { status: "pending", message: `Thanks. Once reviewed it shows as "Listed by ${site}", never as owned.` };
  }

  await saveSubmission({ handle, address, sourceKind: input.sourceKind, sourceUrl, note, status: "pending", checkResult: "needs review" });
  return { status: "pending", message: "Thanks. A person reviews it before it counts." };
}

export class SubmitError extends Error {}

async function oembedText(url: string): Promise<string> {
  try {
    const r = await fetch(`https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(url)}`, { cache: "no-store" });
    if (!r.ok) return "";
    return textFromOembedHtml(((await r.json()) as { html: string }).html);
  } catch {
    return "";
  }
}
