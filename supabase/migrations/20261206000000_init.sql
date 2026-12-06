-- Said vs Did: initial schema.
-- All access goes through the server with the service role key, so RLS is on with no
-- public policies: the anon key can read nothing.

create table if not exists influencers (
  id uuid primary key default gen_random_uuid(),
  handle text not null unique,               -- lowercase, no @
  name text not null,
  platform text not null check (platform in ('x', 'telegram')),
  avatar_url text,
  created_at timestamptz not null default now()
);

-- A wallet is listed only with a public source showing who it belongs to.
create table if not exists wallets (
  address text primary key,
  influencer_id uuid not null references influencers (id) on delete cascade,
  source text not null,                      -- e.g. "their own post", "SNS name"
  source_url text not null,
  added_at timestamptz not null default now(),
  disputed boolean not null default false     -- set by "Report wrong wallet" review
);
create index if not exists wallets_influencer_idx on wallets (influencer_id);

create table if not exists calls (
  id uuid primary key default gen_random_uuid(),
  influencer_id uuid references influencers (id) on delete set null,
  handle text,                               -- as given, even when not in influencers
  platform text check (platform in ('x', 'telegram')),
  post_url text,
  post_text text,
  mint text not null,
  symbol text,
  called_at timestamptz not null,
  time_source text not null check (time_source in ('x_snowflake', 'telegram', 'entered')),
  created_at timestamptz not null default now(),
  unique (post_url, mint)
);
create index if not exists calls_influencer_idx on calls (influencer_id, called_at desc);

create table if not exists receipts (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references calls (id) on delete cascade,
  wallets text[] not null,
  body jsonb not null,                       -- the ReceiptBundle as computed
  sha256 text not null,                      -- hash of the canonical body
  verdict text not null,
  follower_24h_pct double precision,
  bought_before boolean not null,
  sold_within_24h boolean not null,
  computed_at timestamptz not null default now(),
  anchor_signature text,                     -- Solana Memo tx: svd:v1:<id>:<sha256>
  anchored_at timestamptz
);
create index if not exists receipts_call_idx on receipts (call_id, computed_at desc);

-- Cache of CoinGecko responses so the demo never pays for the same call twice.
create table if not exists cg_cache (
  key text primary key,                      -- path + query string, never the API key
  body jsonb not null,
  fetched_at timestamptz not null default now(),
  ttl_s integer not null
);

alter table influencers enable row level security;
alter table wallets enable row level security;
alter table calls enable row level security;
alter table receipts enable row level security;
alter table cg_cache enable row level security;
