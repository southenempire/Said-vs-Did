-- Callers with no wallet on file are ranked on what followers got. A receipt with no
-- wallets at all (built in "no wallet on file" mode) now counts toward the record next
-- to sourced receipts. It says nothing about their own trades: bought_before and
-- sold_within_24h are false for it, and the pages show "no wallet on file" instead of
-- those figures when the influencer has no wallets.
create or replace view influencer_receipts with (security_invoker = true) as
select distinct on (r.call_id)
  c.influencer_id, r.id as receipt_id, r.call_id, c.mint, c.symbol, c.called_at, c.post_url,
  r.verdict, r.follower_24h_pct, r.bought_before, r.sold_within_24h, r.first_sell_after_min,
  r.sha256, r.anchor_signature, r.computed_at
from receipts r
join calls c on c.id = r.call_id
where (r.sourced or cardinality(r.wallets) = 0) and c.influencer_id is not null
order by r.call_id, r.sourced desc, r.computed_at desc;

revoke all on influencer_receipts, influencer_stats from anon, authenticated;
