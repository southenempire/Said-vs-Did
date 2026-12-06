import "server-only";
import { PublicKey } from "@solana/web3.js";
import { env } from "./env";
import { twitterRegistryKey } from "./sns-key";

// SNS X-handle registry (Bonfida). A handle is registered only after its owner
// tweets the wallet address and signs with that wallet, and an oracle checks both,
// so a hit is the influencer's own public claim. The registry is case sensitive.
/** The wallet registered for an X handle in SNS, trying the spellings given, or null. */
export async function snsWalletForHandle(spellings: string[]): Promise<{ wallet: string; registry: string; handle: string } | null> {
  const tried = [...new Set(spellings.map((h) => h.replace(/^@/, "").trim()).filter(Boolean))];
  for (const handle of tried) {
    const key = twitterRegistryKey(handle);
    const res = await fetch(env.solanaRpc(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [key.toBase58(), { encoding: "base64", dataSlice: { offset: 32, length: 32 } }] }),
      cache: "no-store",
    }).catch(() => null);
    if (!res?.ok) continue;
    const j = (await res.json()) as { result?: { value: { data: [string, string] } | null } };
    const data = j.result?.value?.data?.[0];
    if (!data) continue;
    const owner = new PublicKey(Buffer.from(data, "base64"));
    if (owner.equals(PublicKey.default)) continue;
    return { wallet: owner.toBase58(), registry: key.toBase58(), handle };
  }
  return null;
}
