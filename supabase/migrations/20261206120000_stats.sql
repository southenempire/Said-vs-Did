-- Said vs Did: what the leaderboard and scorecards read.
-- A receipt counts toward an influencer's record only when every wallet in it is a
-- sourced, undisputed wallet of that influencer (`sourced`), and only the newest
-- receipt per call counts.

alter table receipts add column if not exists sourced boolean not null default false;
alter table receipts add column if not exists first_sell_after_min double precision;

create or replace view influencer_receipts with (security_invoker = true) as
select distinct on (r.call_id)
  c.influencer_id, r.id as receipt_id, r.call_id, c.mint, c.symbol, c.called_at, c.post_url,
  r.verdict, r.follower_24h_pct, r.bought_before, r.sold_within_24h, r.first_sell_after_min,
  r.sha256, r.anchor_signature, r.computed_at
from receipts r
join calls c on c.id = r.call_id
where r.sourced and c.influencer_id is not null
order by r.call_id, r.computed_at desc;

create or replace view influencer_stats with (security_invoker = true) as
select
  i.id, i.handle, i.name, i.platform, i.avatar_url,
  count(ir.receipt_id)::int as calls,
  percentile_cont(0.5) within group (order by ir.follower_24h_pct) as median_follower_24h_pct,
  count(*) filter (where ir.bought_before)::int as bought_before,
  count(*) filter (where ir.sold_within_24h)::int as sold_within_24h,
  percentile_cont(0.5) within group (order by ir.first_sell_after_min) as median_first_sell_min,
  min(ir.called_at) as first_call_at,
  max(ir.called_at) as last_call_at,
  (select count(*)::int from wallets w where w.influencer_id = i.id and not w.disputed) as wallets
from influencers i
left join influencer_receipts ir on ir.influencer_id = i.id
group by i.id;

-- "Report wrong wallet": anyone can report; a person reviews before a wallet is disputed.
create table if not exists wallet_reports (
  id uuid primary key default gen_random_uuid(),
  address text not null references wallets (address) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 1000),
  evidence_url text,
  created_at timestamptz not null default now(),
  reviewed boolean not null default false
);
alter table wallet_reports enable row level security;

-- Views are reached only with the service role; keep anon and authenticated out.
revoke all on influencer_receipts, influencer_stats from anon, authenticated;
