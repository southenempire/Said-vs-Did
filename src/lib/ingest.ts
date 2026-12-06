// Turning a pasted post into a call. Pure functions: no network, no secrets.

const TWITTER_EPOCH_MS = 1288834974657n;

/** Exact post time in ms from an X post ID (a Snowflake): (id >> 22) + epoch. */
export function snowflakeToMs(id: string): number {
  if (!/^\d{7,20}$/.test(id)) throw new Error(`Not an X post id: ${id}`);
  return Number((BigInt(id) >> 22n) + TWITTER_EPOCH_MS);
}

export type ParsedLink =
  | { kind: "x"; handle: string; postId: string; calledAt: number; url: string }
  | { kind: "telegram"; channel: string; postId: string; url: string };

export function parsePostUrl(input: string): ParsedLink | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|mobile\.)/, "");
  const parts = u.pathname.split("/").filter(Boolean);

  if (["x.com", "twitter.com", "fxtwitter.com", "vxtwitter.com", "fixupx.com"].includes(host)) {
    const i = parts.indexOf("status");
    if (i === 1 && parts[2] && /^\d+$/.test(parts[2])) {
      const postId = parts[2];
      return {
        kind: "x",
        handle: parts[0].toLowerCase(),
        postId,
        calledAt: snowflakeToMs(postId),
        url: `https://x.com/${parts[0]}/status/${postId}`,
      };
    }
  }
  if (host === "t.me") {
    const p = parts[0] === "s" ? parts.slice(1) : parts;
    if (p.length >= 2 && /^\d+$/.test(p[1])) {
      return { kind: "telegram", channel: p[0], postId: p[1], url: `https://t.me/${p[0]}/${p[1]}` };
    }
  }
  return null;
}

const BASE58 = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;

/** Candidate Solana mints in post text. Each still has to be confirmed on CoinGecko. */
export function extractMints(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.match(BASE58) ?? []) {
    // pump.fun style "...pump" suffixes are valid base58 too; keep them.
    out.add(m);
  }
  return [...out];
}

export function extractCashtags(text: string): string[] {
  return [...new Set((text.match(/\$[A-Za-z][A-Za-z0-9_]{1,15}/g) ?? []).map((t) => t.slice(1).toUpperCase()))];
}

/** Telegram public post time: the datetime attribute on t.me/s/<channel>/<id>. */
export function telegramTimeFromHtml(html: string, postId: string, channel: string): number | null {
  const marker = `data-post="${channel}/${postId}"`;
  const at = html.indexOf(marker);
  const slice = at >= 0 ? html.slice(at, at + 20000) : html;
  const m = slice.match(/<time[^>]*datetime="([^"]+)"/);
  return m ? Date.parse(m[1]) : null;
}

/** Plain text from X's oEmbed HTML blockquote. */
export function textFromOembedHtml(html: string): string {
  const p = html.match(/<p[^>]*>([\s\S]*?)<\/p>/);
  const raw = p ? p[1] : html;
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<a [^>]*>([\s\S]*?)<\/a>/gi, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .trim();
}
