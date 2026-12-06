import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";

// SNS X-handle registry key, as in @bonfida/spl-name-service getTwitterRegistryKey:
// sha256("SPL Name Service" + handle), no name class, parent = the .twitter root.
const NAME_PROGRAM = new PublicKey("namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX");
const TWITTER_ROOT = new PublicKey("4YcexoW3r78zz16J2aqmukBLRwGq6rAvWzJpkYAXqebv");

export function twitterRegistryKey(handle: string): PublicKey {
  const hashed = createHash("sha256").update("SPL Name Service" + handle, "utf8").digest();
  return PublicKey.findProgramAddressSync([hashed, Buffer.alloc(32), TWITTER_ROOT.toBuffer()], NAME_PROGRAM)[0];
}
