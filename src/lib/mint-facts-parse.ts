// What the token's mint account lets its issuer do, read straight from the chain.
// SPL Token mints have two powers (mint more, freeze holders). Token-2022 mints can
// add extensions that change what a follower's tokens can do after they buy:
// a transfer fee, a permanent delegate that can move or burn any holder's balance,
// a transfer hook that runs on every transfer, a pause switch, frozen new accounts.
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export type MintFact = { label: string; risk: boolean; detail?: string };
export type MintFacts = { program: "SPL Token" | "Token-2022"; facts: MintFact[] };

type Ext = { extension: string; state?: Record<string, unknown> };
export type ParsedMint = {
  owner: string;
  data: { parsed?: { type?: string; info?: { mintAuthority?: string | null; freezeAuthority?: string | null; extensions?: Ext[] } } };
};

const NONE = "11111111111111111111111111111111";
const set = (v: unknown): v is string => typeof v === "string" && v !== "" && v !== NONE;

/** Facts from a jsonParsed mint account; null when it isn't a token mint. */
export function factsFromMint(acc: ParsedMint | null): MintFacts | null {
  if (!acc || (acc.owner !== TOKEN_PROGRAM && acc.owner !== TOKEN_2022_PROGRAM)) return null;
  const info = acc.data.parsed?.type === "mint" ? acc.data.parsed.info : undefined;
  if (!info) return null;
  const facts: MintFact[] = [
    set(info.mintAuthority) ? { label: "Can mint more", risk: true, detail: `Mint authority ${info.mintAuthority}` } : { label: "Supply fixed", risk: false, detail: "No mint authority" },
    set(info.freezeAuthority) ? { label: "Can freeze holders", risk: true, detail: `Freeze authority ${info.freezeAuthority}` } : { label: "No freeze", risk: false, detail: "No freeze authority" },
  ];
  for (const e of info.extensions ?? []) {
    const s = e.state ?? {};
    switch (e.extension) {
      case "transferFeeConfig": {
        const fee = (s.newerTransferFee as { transferFeeBasisPoints?: number } | undefined)?.transferFeeBasisPoints ?? 0;
        if (fee > 0) facts.push({ label: `Transfer fee ${fee / 100}%`, risk: true, detail: "Taken on every transfer, including buys and sells" });
        else if (set(s.transferFeeConfigAuthority)) facts.push({ label: "Transfer fee can be switched on", risk: true, detail: `Fee authority ${s.transferFeeConfigAuthority}` });
        break;
      }
      case "permanentDelegate":
        if (set(s.delegate)) facts.push({ label: "Permanent delegate", risk: true, detail: `${s.delegate} can move or burn any holder's tokens` });
        break;
      case "transferHook":
        if (set(s.programId)) facts.push({ label: "Transfer hook", risk: true, detail: `Program ${s.programId} runs on every transfer and can block it` });
        else if (set(s.authority)) facts.push({ label: "Transfer hook can be set", risk: true, detail: `Hook authority ${s.authority}` });
        break;
      case "pausableConfig":
        if (set(s.authority)) facts.push({ label: s.paused ? "Paused" : "Can be paused", risk: true, detail: `Pause authority ${s.authority}` });
        break;
      case "defaultAccountState":
        if (s.accountState === "frozen") facts.push({ label: "New holders start frozen", risk: true, detail: "Accounts need the issuer's thaw before they can sell" });
        break;
      case "nonTransferable":
        facts.push({ label: "Non-transferable", risk: true });
        break;
      case "interestBearingConfig":
      case "scaledUiAmountConfig":
        facts.push({ label: "Displayed amounts are scaled", risk: false, detail: "Wallets show a multiplied balance; raw balances don't change" });
        break;
    }
  }
  return { program: acc.owner === TOKEN_2022_PROGRAM ? "Token-2022" : "SPL Token", facts };
}

