import { describe, expect, it } from "vitest";
import { twitterRegistryKey } from "../sns-key";

describe("SNS X-handle registry key", () => {
  it("matches the on-chain registry account for a registered handle", () => {
    // Checked on mainnet 6 Dec 2026: this account exists and holds the handle's wallet.
    expect(twitterRegistryKey("portalsrus").toBase58()).toBe("55ArkMoLi8qqJCvqwULBM9p42qEut15cUqKkXYEmZtNw");
  });
  it("is case sensitive, like the registry", () => {
    expect(twitterRegistryKey("Jerry10205").toBase58()).not.toBe(twitterRegistryKey("jerry10205").toBase58());
  });
});
