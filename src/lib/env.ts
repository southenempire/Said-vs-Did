import "server-only";

// Every secret is read here and only here. This module imports "server-only",
// so a client component that pulls it in fails the build instead of leaking keys.
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export const env = {
  coingeckoKey: () => required("COINGECKO_API_KEY"),
  coingeckoBase: () => process.env.COINGECKO_BASE_URL || "https://pro-api.coingecko.com/api/v3",
  heliusKey: () => required("HELIUS_API_KEY"),
  // Optional: without these the app runs, it just doesn't store receipts.
  supabaseUrl: () => process.env.SUPABASE_URL || null,
  supabaseKey: () => process.env.SUPABASE_SERVICE_ROLE_KEY || null,
  // Server-side Solana RPC: Helius when a key is set, so the key never reaches the browser.
  solanaRpc: () =>
    process.env.HELIUS_API_KEY ? `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_API_KEY}` : process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
};
