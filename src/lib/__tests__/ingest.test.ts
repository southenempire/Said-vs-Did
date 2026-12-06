import { describe, expect, it } from "vitest";
import { extractCashtags, extractMints, parsePostUrl, snowflakeToMs, telegramTimeFromHtml, textFromOembedHtml } from "../ingest";

describe("snowflakeToMs", () => {
  it("adds the X epoch to the top bits", () => {
    const id = ((1_000_000n << 22n) + 12345n).toString();
    expect(snowflakeToMs(id)).toBe(1288834974657 + 1_000_000);
  });
  it("decodes a real post id to its documented time", () => {
    // x.com/elonmusk/status/1585341984679469056 was posted 2022-10-26T18:39:04.xxxZ
    const t = new Date(snowflakeToMs("1585341984679469056")).toISOString();
    expect(t.startsWith("2022-10-26T18:")).toBe(true);
  });
});

describe("parsePostUrl", () => {
  it("parses x.com and twitter.com links with query strings", () => {
    const p = parsePostUrl("https://twitter.com/SomeOne/status/1585341984679469056?s=20");
    expect(p).toMatchObject({ kind: "x", handle: "someone", postId: "1585341984679469056" });
  });
  it("parses telegram links", () => {
    expect(parsePostUrl("https://t.me/s/chan/123")).toMatchObject({ kind: "telegram", channel: "chan", postId: "123" });
    expect(parsePostUrl("https://t.me/chan/123")).toMatchObject({ kind: "telegram", channel: "chan", postId: "123" });
  });
  it("rejects other links", () => {
    expect(parsePostUrl("https://example.com/a/status/1")).toBeNull();
    expect(parsePostUrl("not a url")).toBeNull();
  });
});

describe("text extraction", () => {
  it("finds base58 mints and cashtags", () => {
    const text = "aping $BONK and $wif here DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 lfg";
    expect(extractMints(text)).toEqual(["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"]);
    expect(extractCashtags(text)).toEqual(["BONK", "WIF"]);
  });
  it("reads oEmbed html", () => {
    const html = '<blockquote class="twitter-tweet"><p lang="en" dir="ltr">buy <a href="x">$ABC</a> now<br>CA: abc &amp; more</p>&mdash; X</blockquote>';
    expect(textFromOembedHtml(html)).toBe("buy $ABC now\nCA: abc & more");
  });
  it("reads telegram datetime for the right post", () => {
    const html = '<div data-post="chan/1"><time datetime="2026-01-01T00:00:00+00:00"></time></div><div data-post="chan/2"><time datetime="2026-02-02T10:00:00+00:00"></time></div>';
    expect(telegramTimeFromHtml(html, "2", "chan")).toBe(Date.parse("2026-02-02T10:00:00Z"));
  });
});
