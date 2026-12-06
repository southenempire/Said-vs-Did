# Said vs Did

Paste an influencer's Solana token call. Said vs Did shows what that person's **publicly disclosed wallets** did around the call, and how a follower who bought on the call would have done. Every receipt can be anchored on Solana with a Memo transaction.

**Live app:** https://said-vs-did-tau.vercel.app

![Check a call](docs/screenshots/home.png)

Built for **Long Tail: a CoinGecko API × Superteam Solana hackathon** (1–15 December 2026), Analytics, Data & Media track.

> **Built from 1 Dec 2026.** Everything in this repository was written during the hackathon, starting 6 Dec 2026. See [What's new](#whats-new-during-the-hackathon).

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
| `/onchain/simple/networks/solana/token_price/{mints}` | "Now" return for followers |

Attribution follows the CoinGecko attribution guide: "Data provided by [CoinGecko](https://www.coingecko.com/en/api)", linked, is shown beside every chart, table and stat that uses CoinGecko data, in the site footer, and on the share card image.

## How Solana is used

- Wallet swap history from Helius Enhanced Transactions for calls older than 30 days, and as a cross-check.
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
| `GET /api/og?id=` | 1200×630 share card for a stored receipt |
| `GET /api/anchor?id=` | Memo text and a fresh blockhash for anchoring |
| `POST /api/anchor` | `{ id, signature }` → checks on-chain that the tx carries the memo, then records it |
| `POST /api/report` | `{ address, reason, evidenceUrl? }` → queues a wrong-wallet report for review |

Pages: `/` (check a call), `/receipt` (fresh receipt), `/r/{id}` (stored receipt), `/r/{id}/story` (scroll replay), `/leaderboard`, `/scorecards`, `/scorecards/{handle}`.

## Storage (Supabase)

Schema in `supabase/migrations/`. All access is server-side with the secret key (`SUPABASE_SERVICE_ROLE_KEY`); RLS is on with no policies and the `anon`/`authenticated` roles have no table privileges.

- `influencers`, `wallets` (each with `source` + `source_url`, `disputed`), `wallet_reports`
- `calls`, `receipts` (body, sha256, verdict, `sourced`, anchor signature)
- `cg_cache`: CoinGecko responses shared across server instances
- Views `influencer_receipts` (newest receipt per call, sourced wallets only) and `influencer_stats` feed the leaderboard and scorecards.

To add an influencer, insert into `influencers`, then one `wallets` row per wallet with the public source that shows they own it.

## Rules the app keeps

- Only wallets with a public source are used, and the source is shown on every receipt and scorecard.
- Verdicts state facts ("Bought 3h before calling · Sold 62% within 1h"), never labels.
- Wrong-wallet reports are one click away wherever a wallet is shown.

## What's new during the hackathon

Everything. Log of work, newest first:

- **6 Dec 2026 (3):** Supabase storage live: receipts saved with a permanent link (`/r/{id}`) and SHA-256 of the canonical body, CoinGecko response cache in `cg_cache`, stats views. Leaderboard, scorecards with wrong-wallet reports, scroll-replay receipt story, wallet connect (Phantom, Solflare, Backpack) and Memo anchoring verified on-chain by the server.
- **6 Dec 2026 (2):** Verified the CoinGecko key and real response shapes (pool `/trades` returns only the latest 300 trades, so older wallet history comes from Helius); Helius enhanced-transaction swap client; `/api/receipt` (hourly + minute candles, CoinGecko trades + Helius swaps, engine); home page with the call form and the receipt page from the UI design, light and dark.
- **6 Dec 2026:** Next.js app scaffold; server-only CoinGecko Onchain client with caching; post ingestion (X Snowflake time, oEmbed text, Telegram time, mint and cashtag extraction); matching engine (entry, sells, follower returns, drawdown, verdict, scorecard) with unit tests; `/api/health`, `/api/token/{mint}`, `/api/ingest`.
