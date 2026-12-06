-- Defence in depth: RLS already blocks the anon and authenticated roles; take their
-- table privileges away too. Only the server's service role reads and writes.
revoke all on influencers, wallets, calls, receipts, cg_cache, wallet_reports from anon, authenticated;
