import { describe, expect, it } from "vitest";
import { factsFromMint, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "../mint-facts-parse";

const mint = (owner: string, info: Record<string, unknown>) => ({ owner, data: { parsed: { type: "mint", info } } });

describe("mint facts", () => {
  it("reads a renounced SPL mint as fixed supply, no freeze", () => {
    const m = factsFromMint(mint(TOKEN_PROGRAM, { mintAuthority: null, freezeAuthority: null }));
    expect(m?.program).toBe("SPL Token");
    expect(m?.facts.map((f) => [f.label, f.risk])).toEqual([["Supply fixed", false], ["No freeze", false]]);
  });
  it("flags active authorities", () => {
    const m = factsFromMint(mint(TOKEN_PROGRAM, { mintAuthority: "A1", freezeAuthority: "F1" }));
    expect(m?.facts.filter((f) => f.risk).map((f) => f.label)).toEqual(["Can mint more", "Can freeze holders"]);
  });
  it("flags Token-2022 extensions that change what holders can do", () => {
    const m = factsFromMint(mint(TOKEN_2022_PROGRAM, {
      mintAuthority: null, freezeAuthority: null,
      extensions: [
        { extension: "transferFeeConfig", state: { newerTransferFee: { transferFeeBasisPoints: 250 }, transferFeeConfigAuthority: "X" } },
        { extension: "permanentDelegate", state: { delegate: "D1" } },
        { extension: "transferHook", state: { authority: null, programId: "H1" } },
        { extension: "defaultAccountState", state: { accountState: "frozen" } },
        { extension: "metadataPointer", state: {} },
      ],
    }));
    expect(m?.program).toBe("Token-2022");
    expect(m?.facts.slice(2).map((f) => f.label)).toEqual(["Transfer fee 2.5%", "Permanent delegate", "Transfer hook", "New holders start frozen"]);
  });
  it("notes a zero fee that its authority can raise, and skips an unset hook", () => {
    const m = factsFromMint(mint(TOKEN_2022_PROGRAM, {
      extensions: [
        { extension: "transferFeeConfig", state: { newerTransferFee: { transferFeeBasisPoints: 0 }, transferFeeConfigAuthority: null } },
        { extension: "transferHook", state: { authority: null, programId: null } },
      ],
    }));
    expect(m?.facts.slice(2)).toEqual([]);
  });
  it("ignores accounts that are not token mints", () => {
    expect(factsFromMint(null)).toBeNull();
    expect(factsFromMint({ owner: "11111111111111111111111111111111", data: {} })).toBeNull();
    expect(factsFromMint({ owner: TOKEN_PROGRAM, data: { parsed: { type: "account", info: {} } } })).toBeNull();
  });
});
