# Said vs Did

Paste an influencer's Solana token call. Said vs Did shows what that person's **publicly disclosed wallets** did around the call, and how a follower who bought on the call would have done. Every receipt can be anchored on Solana with a Memo transaction.

**Live app:** https://said-vs-did-tau.vercel.app · **Demo video:** https://youtu.be/xvM9RyUHnLs

**Anchored on mainnet:** receipt [`30d0c28c`](https://said-vs-did-tau.vercel.app/r/30d0c28c-1e58-4d8a-9cf6-2d768071dd5f) is sealed in [this Solana Memo transaction](https://solscan.io/tx/2xK4gNhKHurJYuSruNy6mCs9XZ8JdYx4XS52NTFyBvuvrvd2YdtXrQaoC6riD1WWqZiMxAWy4s7NPAEpxWgaLsyg) (`svd:v1:30d0c28c-…:14fe5ae7…`). Re-hash [its public JSON](https://said-vs-did-tau.vercel.app/api/receipt/30d0c28c-1e58-4d8a-9cf6-2d768071dd5f) and compare.

![Check a call](docs/screenshots/home.png)

Built for **Long Tail: a CoinGecko API × Superteam Solana hackathon** (1–15 December 2026), Analytics, Data & Media track.

> **Built during the hackathon.** The first commit is from 6 Dec 2026, inside the 1–15 Dec build window, and everything in this repository was written since. See [What's new](#whats-new-during-the-hackathon).

## What the receipts say so far

Across 17 calls from 5 callers, a follower who bought one minute after the post was down 24 hours later on 14 of them; the median call was −65% after a day. Where we hold the caller's sourced wallet (7 calls), they had bought before posting in 3 and sold within 24 hours in 2. The home page shows these numbers live from every stored receipt (one per call, the project's own demo wallet left out); the figures here are from 11 Dec 2026.

## What it does

1. **Paste a call:** an X post link, a public Telegram post link, or a contract address plus a handle.
2. **Call time:** decoded exactly from the X post ID, a Snowflake: `(id >> 22) + 1288834974657` ms. Telegram uses the post's `datetime`. No X login or API needed.
3. **Token:** Solana mints in the post are confirmed on CoinGecko. A lone `$CASHTAG` asks the user to pick; nothing is guessed.
4. **Receipt:** entry before the call, sells within 1h / 24h / 7d, a follower's return at 1h / 24h / 7d / now, maximum drawdown, and a one-line verdict that states facts only.
5. **Scorecards and leaderboard** across every influencer's calls.
6. **Anchoring:** the receipt's SHA-256 goes into a Solana Memo signed by the user's wallet.

## Screenshots

| Receipt | Scorecard |
| --- | --- |
| ![Receipt](docs/screenshots/receipt.png) | ![Scorecard](docs/screenshots/scorecard.png) |

## How CoinGecko API is used

All calls go through one server-side client, `src/lib/coingecko.ts`, using the Pro base URL `https://pro-api.coingecko.com/api/v3` and the `x-cg-pro-api-key` header. Responses are cached.

| Endpoint | Used for |
| --- | --- |
| `/onchain/networks/solana/tokens/{mint}?include=top_pools` | Confirm a mint, pick the deepest pool |
| `/onchain/networks/solana/tokens/{mint}/info` | Name and image for the card |
| `/onchain/networks/solana/pools/{pool}/ohlcv/minute` | Price path around the call |
| `/onchain/networks/solana/pools/{pool}/trades?trading_period=30d` | The influencer's own trades, matched on `tx_from_address` |
| `/onchain/search/pools?network=solana` | Resolve a `$TICKER` to candidate tokens |
| `/onchain/simple/networks/solana/token_price/{mints}` | "Now" return for followers |

Attribution follows the CoinGecko attribution guide: "Data provided by [CoinGecko](https://www.coingecko.com/en/api)", linked, is shown beside every chart, table and stat that uses CoinGecko data, in the site footer, and on the share card image.

## How Solana is used

- Wallet swap history from Helius Enhanced Transactions for calls older than 30 days, and as a cross-check.
- Each receipt shows what the token's mint lets its issuer do right now, read from the mint account (`getAccountInfo`, jsonParsed): mint and freeze authority, and Token-2022 extensions that change what a holder can do (transfer fee, permanent delegate, transfer hook, pause, frozen new accounts). Shown beside the receipt, not part of the hashed body.
- Receipts are anchored with the Memo program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`), memo `svd:v1:<receipt_id>:<sha256>`, signed by the user's own wallet. Anyone can re-hash the public receipt JSON and compare.

## Setup

```bash
git clone https://github.com/southenempire/said-vs-did
cd said-vs-did
npm install
cp .env.example .env   # then fill in the keys
# create the tables: run the files in supabase/migrations/ in order
# (Supabase SQL editor, or `supabase link && supabase db push`)
npm run dev            # http://localhost:3000
```

Check the CoinGecko key works: `curl localhost:3000/api/health`.

Keys are read only on the server (`src/lib/env.ts` imports `server-only`). None use the `NEXT_PUBLIC_` prefix, and `.env` is gitignored.

```bash
npm test         # engine and ingest unit tests
npm run typecheck
npm run lint
```

## API

| Route | What it does |
| --- | --- |
| `GET /api/health` | Pings CoinGecko with the server key |
| `GET /api/token/{mint}` | Confirms a mint on CoinGecko and lists its pools |
| `POST /api/ingest` | `{ url }` or `{ mint, handle, calledAt }` → call time, post text, confirmed tokens, and what is still needed from the user |
| `POST /api/receipt` | `{ mint, calledAt, wallets }` → the full receipt with every swap behind it |
| `GET /api/receipt/{id}` | The stored receipt as the exact canonical JSON that was hashed: `curl -s …/api/receipt/{id} \| shasum -a 256` gives the hash in its memo |
| `GET /api/og?id=` | 1200×630 share card for a stored receipt |
| `GET /api/anchor?id=` | Memo text and a fresh blockhash for anchoring |
| `POST /api/anchor` | `{ id, signature }` → checks on-chain that the tx carries the memo, then records it |
| `POST /api/wallets` | `{ handle, sourceKind, address?, sourceUrl?, note? }` → adds a wallet with its source (own post and SNS checked on the spot, others queued for review) |
| `POST /api/report` | `{ address, reason, evidenceUrl? }` → queues a wrong-wallet report for review |

Pages: `/` (check a call), `/receipt` (fresh receipt), `/r/{id}` (stored receipt), `/r/{id}/story` (scroll replay), `/leaderboard`, `/scorecards`, `/scorecards/{handle}`, `/wallets/add`.

## Storage (Supabase)

Schema in `supabase/migrations/`. All access is server-side with the secret key (`SUPABASE_SERVICE_ROLE_KEY`); RLS is on with no policies and the `anon`/`authenticated` roles have no table privileges.

- `influencers`, `wallets` (each with `source` + `source_url`, `disputed`), `wallet_reports`
- `calls`, `receipts` (body, sha256, verdict, `sourced`, anchor signature)
- `cg_cache`: CoinGecko responses shared across server instances
- Views `influencer_receipts` (newest receipt per call, sourced wallets only) and `influencer_stats` feed the leaderboard and scorecards.

To add an influencer, insert into `influencers`, then one `wallets` row per wallet with the public source that shows they own it.

## Where influencer wallets come from

A wallet only counts for an influencer with a public source, and every wallet shows its tier and source link.

| Tier | What it means | How it gets in |
| --- | --- | --- |
| **Verified** | They showed the wallet themselves | Their own X post containing the address (checked automatically from the post text), the SNS X-handle registry (checked on-chain), or their bio after review |
| **Listed** | A public KOL tracker page (Kolscan, GMGN, Cielo) lists it for them; shown as "Listed by Kolscan", never "owned by" | Submitted with the page link at `/wallets/add`, then reviewed. Nothing is scraped: these sites publish no API or export for this, so pages are added by hand with their links |
| **Suspected** | A timing pattern only: the wallet bought in the 30 minutes before their calls of at least two different tokens | Found automatically from CoinGecko pool trades each time a receipt is checked (`pre_call_buys` table, `suspected_wallets` view). Shown on the scorecard with the trades as evidence; never counted in stats |

- **SNS:** when a call comes in for a handle with no wallets, the app checks the SNS X-handle registry on-chain (`src/lib/sns.ts`). A handle is in that registry only after its owner tweeted the wallet and signed with it.
- **Review:** pending submissions are in `wallet_submissions`. Approve one with `select approve_wallet_submission('<id>');` in the Supabase SQL editor; it adds the wallet with the right tier and source label.

## Tickers

A post that names only a `$TICKER` is looked up with CoinGecko `/onchain/search/pools` on Solana. Pools created after the post are dropped; matches are ranked by whether CoinGecko lists the coin, then by 24h volume (reserve is easy to fake on a fresh pool). The user confirms the token from the top five; nothing is picked silently.

## Rules the app keeps

- Only wallets with a public source are used, and the source is shown on every receipt and scorecard.
- Verdicts state facts ("Bought 3h before calling · Sold 62% within 1h"), never labels.
- Wrong-wallet reports are one click away wherever a wallet is shown.

## What's new during the hackathon

Everything. Log of work, newest first:

- **11 Dec 2026 (2):** Home page headline finding, computed live from every stored receipt; README demo video link.
- **11 Dec 2026:** Home page receipt that replays itself; deeper Helius history; current top holders on each receipt with call-linked wallets marked; callers' X profile pictures.
- **7 Dec 2026:** Receipts for callers with no known wallet: follower outcome plus the wallets that bought in the hour before the post; fix for busy KOL wallets; mobile layout for the receipt page.
- **6 Dec 2026 (5):** Public receipt JSON at `/api/receipt/{id}` so anyone can re-hash a receipt and match its memo; live mint facts (authorities, Token-2022 extensions) on every receipt; "Open in Phantom / Solflare" links on phones with no wallet in the browser.

- **6 Dec 2026 (4):** `$TICKER` lookup with a token picker; wallet sourcing with Verified / Listed tiers, SNS X-handle registry lookup, `/wallets/add` with automatic checks and review queue; suspected-wallet finder from pre-call buys.

- **6 Dec 2026 (3):** Supabase storage live: receipts saved with a permanent link (`/r/{id}`) and SHA-256 of the canonical body, CoinGecko response cache in `cg_cache`, stats views. Leaderboard, scorecards with wrong-wallet reports, scroll-replay receipt story, wallet connect (Phantom, Solflare, Backpack) and Memo anchoring verified on-chain by the server.
- **6 Dec 2026 (2):** Verified the CoinGecko key and real response shapes (pool `/trades` returns only the latest 300 trades, so older wallet history comes from Helius); Helius enhanced-transaction swap client; `/api/receipt` (hourly + minute candles, CoinGecko trades + Helius swaps, engine); home page with the call form and the receipt page from the UI design, light and dark.
- **6 Dec 2026:** Next.js app scaffold; server-only CoinGecko Onchain client with caching; post ingestion (X Snowflake time, oEmbed text, Telegram time, mint and cashtag extraction); matching engine (entry, sells, follower returns, drawdown, verdict, scorecard) with unit tests; `/api/health`, `/api/token/{mint}`, `/api/ingest`.
