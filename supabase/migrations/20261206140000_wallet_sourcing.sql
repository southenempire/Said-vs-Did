-- Wallet sourcing: community submissions with a source link, and the
-- "suspected, on-chain pattern" finder. Suspected wallets are never treated as
-- the influencer's own: they never enter `wallets` and never count in stats.

create table if not exists wallet_submissions (
  id uuid primary key default gen_random_uuid(),
  handle text not null,                        -- lowercase, no @
  address text not null,
  source_kind text not null check (source_kind in ('own_post', 'bio', 'sns', 'other')),
  source_url text not null,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  check_result text,                           -- what the automatic check found
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (handle, address, source_url)
);
create index if not exists wallet_submissions_status_idx on wallet_submissions (status, created_at desc);

-- Buys of the called token by any wallet in the 30 minutes before a call, from
-- CoinGecko pool trades fetched while computing the receipt.
create table if not exists pre_call_buys (
  call_id uuid not null references calls (id) on delete cascade,
  handle text not null,
  mint text not null,
  wallet text not null,
  tx text not null,
  ts timestamptz not null,
  minutes_before double precision not null,
  token_amount double precision,
  volume_usd double precision,
  primary key (call_id, tx, wallet)
);
create index if not exists pre_call_buys_handle_idx on pre_call_buys (handle, wallet);

-- A wallet is suspected for a handle when it bought before calls of at least two
-- different tokens. Wallets that do this before many different handles' calls are
-- most likely bots, so they are left out, as are wallets already sourced to the handle.
create or replace view suspected_wallets with (security_invoker = true) as
with per as (
  select handle, wallet, count(distinct mint) as tokens_hit, count(distinct call_id) as calls_hit,
         jsonb_agg(jsonb_build_object('call_id', call_id, 'mint', mint, 'tx', tx, 'ts', ts,
                   'minutes_before', minutes_before, 'volume_usd', volume_usd) order by ts desc) as evidence
  from pre_call_buys
  group by handle, wallet
), handles_per_wallet as (
  select wallet, count(distinct handle) as handles from pre_call_buys group by wallet
), totals as (
  select lower(handle) as handle, count(distinct mint) as tokens_called
  from calls where handle is not null group by lower(handle)
)
select p.handle, p.wallet, p.tokens_hit, p.calls_hit, coalesce(t.tokens_called, 0) as tokens_called, p.evidence
from per p
join handles_per_wallet h on h.wallet = p.wallet
left join totals t on t.handle = p.handle
where p.tokens_hit >= 2
  and h.handles <= 3
  and not exists (
    select 1 from wallets w join influencers i on i.id = w.influencer_id
    where w.address = p.wallet and i.handle = p.handle
  );

alter table wallet_submissions enable row level security;
alter table pre_call_buys enable row level security;
revoke all on wallet_submissions, pre_call_buys, suspected_wallets from anon, authenticated;

-- Tiers: 'verified' = the influencer showed the wallet themselves (own post, bio,
-- SNS X-handle registry); 'listed' = a public KOL tracker page lists it for them.
-- Suspected wallets are a view (above) and never enter this table.
alter table wallets add column if not exists tier text not null default 'verified' check (tier in ('verified', 'listed'));
alter table wallet_submissions drop constraint if exists wallet_submissions_source_kind_check;
alter table wallet_submissions add constraint wallet_submissions_source_kind_check check (source_kind in ('own_post', 'bio', 'sns', 'tracker', 'other'));

-- Review: `select approve_wallet_submission('<id>');` adds the wallet with the right
-- tier and source label; `update wallet_submissions set status = 'rejected' ...` rejects.
create or replace function approve_wallet_submission(sub_id uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare s wallet_submissions; inf_id uuid; host text; site text;
begin
  select * into s from wallet_submissions where id = sub_id;
  if not found then raise exception 'no submission %', sub_id; end if;
  insert into influencers (handle, name, platform) values (s.handle, s.handle, 'x')
    on conflict (handle) do nothing;
  select id into inf_id from influencers where handle = s.handle;
  host := regexp_replace(substring(s.source_url from '^https?://([^/]+)'), '^www\.', '');
  site := case host when 'kolscan.io' then 'Kolscan' when 'gmgn.ai' then 'GMGN'
    when 'app.cielo.finance' then 'Cielo' when 'cielo.finance' then 'Cielo' when 'solscan.io' then 'Solscan' else host end;
  insert into wallets (address, influencer_id, source, source_url, tier)
  values (s.address, inf_id,
    case s.source_kind when 'own_post' then 'Their own post' when 'bio' then 'Their bio'
      when 'sns' then 'SNS X-handle registry' when 'tracker' then 'Listed by ' || site else 'Public source' end,
    s.source_url, case when s.source_kind = 'tracker' then 'listed' else 'verified' end)
  on conflict (address) do nothing;
  update wallet_submissions set status = 'approved', reviewed_at = now() where id = sub_id;
end $$;
revoke all on function approve_wallet_submission(uuid) from public, anon, authenticated;
