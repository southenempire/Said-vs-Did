import { extractCashtags, extractMints, parsePostUrl, telegramTimeFromHtml, textFromOembedHtml } from "@/lib/ingest";
import { getTokenWithPools, searchSolanaTokens, type TokenCandidate } from "@/lib/coingecko";
import { dbEnabled } from "@/lib/db";
import { submitWallet } from "@/lib/wallet-sourcing";
import { lookupInfluencer } from "@/lib/influencers";

// Step 1-3 of the call flow: post link -> time, text, confirmed mints.
// Body: { url } or { mint, handle, calledAt } (calledAt: ISO time).
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { url?: string; mint?: string; handle?: string; calledAt?: string; text?: string };

  let handle: string | null = body.handle?.replace(/^@/, "").toLowerCase() ?? null;
  let calledAt: number | null = body.calledAt ? Date.parse(body.calledAt) : null;
  let text = body.text ?? "";
  let postUrl: string | null = null;
  let platform: "x" | "telegram" | null = null;

  if (body.url) {
    const link = parsePostUrl(body.url);
    if (!link) return Response.json({ error: "Paste an x.com or t.me post link" }, { status: 400 });
    postUrl = link.url;
    platform = link.kind;
    if (link.kind === "x") {
      handle = link.handle;
      calledAt = link.calledAt; // exact, from the post id
      if (!text) text = await xText(link.url);
    } else {
      handle = link.channel.toLowerCase();
      const html = await fetchText(`https://t.me/s/${link.channel}/${link.postId}`);
      calledAt = html ? telegramTimeFromHtml(html, link.postId, link.channel) : null;
      if (!text && html) text = telegramText(html, link.channel, link.postId);
    }
  }

  const mintsInPost = body.mint ? [body.mint] : extractMints(text);
  const confirmed: { mint: string; symbol: string; name: string; pool: string | null }[] = [];
  for (const m of mintsInPost.slice(0, 5)) {
    try {
      const { token, pools } = await getTokenWithPools(m);
      confirmed.push({ mint: token.address, symbol: token.symbol, name: token.name, pool: pools[0]?.address ?? null });
    } catch {
      /* not a token CoinGecko knows: skip, never guess */
    }
  }

  // A post that names only a $TICKER: look the ticker up on CoinGecko and let the
  // user confirm which token, best match first. Never picked silently.
  const cashtags = confirmed.length ? [] : extractCashtags(text);
  const candidates: TokenCandidate[] = [];
  for (const tag of cashtags.slice(0, 3)) {
    candidates.push(...(await searchSolanaTokens(tag, calledAt ?? undefined).catch(() => [])));
  }

  // No sourced wallets yet: check the SNS X-handle registry, where the influencer
  // registered a wallet themselves. A hit is added as verified.
  let known = (await lookupInfluencer(handle))?.wallets.map((w) => w.address) ?? [];
  if (!known.length && handle && platform === "x" && dbEnabled()) {
    const raw = postUrl?.split("/")[3] ?? handle;
    const r = await submitWallet({ handle: raw, sourceKind: "sns" }).catch(() => null);
    if (r?.status === "approved" && r.address) known = [r.address];
  }

  return Response.json({
    platform,
    postUrl,
    handle,
    calledAt: calledAt && !Number.isNaN(calledAt) ? new Date(calledAt).toISOString() : null,
    text,
    tokens: confirmed,
    knownWallets: known,
    cashtags,
    candidates,
    needs: [
      ...(calledAt ? [] : ["calledAt"]),
      ...(confirmed.length ? [] : ["mint"]),
      ...(handle ? [] : ["handle"]),
    ],
    attribution: "Data provided by CoinGecko",
  });
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { "user-agent": "said-vs-did/0.1" }, cache: "no-store" });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

async function xText(url: string): Promise<string> {
  const raw = await fetchText(`https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(url)}`);
  if (!raw) return "";
  try {
    return textFromOembedHtml((JSON.parse(raw) as { html: string }).html);
  } catch {
    return "";
  }
}

function telegramText(html: string, channel: string, postId: string): string {
  const at = html.indexOf(`data-post="${channel}/${postId}"`);
  const slice = at >= 0 ? html.slice(at, at + 20000) : "";
  const m = slice.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
  return m ? textFromOembedHtml(`<p>${m[1]}</p>`) : "";
}
