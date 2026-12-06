import "server-only";
import { env } from "./env";

// Solana Memo anchoring: svd:v1:<receipt_id>:<sha256> in a Memo instruction.
export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(env.solanaRpc(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  const j = (await res.json()) as { result?: T; error?: { message: string } };
  if (j.error) throw new Error(`Solana RPC ${method}: ${j.error.message}`);
  return j.result as T;
}

export const latestBlockhash = () =>
  rpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>("getLatestBlockhash", [{ commitment: "confirmed" }]).then((r) => r.value);

type ParsedTx = {
  meta: { err: unknown } | null;
  transaction: { message: { instructions: { programId: string; parsed?: unknown }[] } };
} | null;

/** True when `signature` is a successful transaction holding exactly this memo. */
export async function txHasMemo(signature: string, memo: string): Promise<"ok" | "pending" | "mismatch"> {
  const tx = await rpc<ParsedTx>("getTransaction", [signature, { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 1 }]);
  if (!tx) return "pending";
  if (tx.meta?.err) return "mismatch";
  const found = tx.transaction.message.instructions.some((ix) => ix.programId === MEMO_PROGRAM && ix.parsed === memo);
  return found ? "ok" : "mismatch";
}
