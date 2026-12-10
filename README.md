# Cerria

An inZOI-inspired 3D life-sim and social city on Solana, powered by live CoinGecko data.

Explore a cel-shaded coastal town, customize your home, work cafe shifts, fish the harbor or Hidden Forest Hollow, and talk with AI residents who react to live Solana market moves. Open your in-game smartphone (CERRIA OS) to check any token's safety in seconds, trade on live CoinGecko & GeckoTerminal charts via Jupiter, browse the NFT marketplace, or rent a commercial lot and open your own 3D shop — paying seamlessly with `SOL`, `USDC`, `RESPITE`, or Solana Pay QR.

- **Hackathon Track:** Long Tail: A CoinGecko API Hackathon on Solana — Consumer Apps with CoinGecko Data
- **Live App:** https://cerrialife.app (runs transactions on Solana Devnet for free testing, with live CoinGecko & GeckoTerminal Mainnet market data)
- **Official Trailer:** https://x.com/CerriaLife/status/2128475650487132213

![Cerria — Cel-Shaded 3D Social City on Solana](./docs/screenshots/01-hero-cerria-city.jpg)

| | |
|---|---|
| ![CoinGecko Live Data Hub 3D Flagship](./docs/screenshots/02-coingecko-live-hub.jpg) | ![Cerria DEX — xStocks, CoinGecko OHLCV & Jupiter](./docs/screenshots/03-cerria-dex-xstocks.jpg) |
| ![Fashion Boutique Catalog & 3D Shop Buildings](./docs/screenshots/04-fashion-boutique-catalog.jpg) | ![Customizable 3D Apartment Life-Sim](./docs/screenshots/05-apartment-life-sim.jpg) |

---

## Core Consumer Highlights

Cerria hides blockchain complexity behind familiar, everyday shopping and city life:

![Atomic Swap-and-Pay Consumer Flow — Boutique to Receipt to CERRIA OS Inbox](./docs/screenshots/06-atomic-pay-flow-sheet.jpg)

1. **Atomic Swap-and-Pay Checkout**
   Players never hit a dead-end "swap tokens first" wall. Across Fashion Boutiques, Player-Owned 3D Shops, Cerria Marketplace, Collection Pass, and Bull vs Bear Arena, the unified checkout (`SolanaPayCheckoutModal.tsx`) automatically selects a usable balance (`RESPITE → USDC → SOL`) or generates a Solana Pay QR (`src/lib/solanaPay.ts`) priced in live CoinGecko USD, settling atomically in `RESPITE`. Supports both single-item instant checkout and multi-item Batch Shopping Bag checkout (`ShopStorefrontTabletModal.tsx`).
2. **Boutique Receipts & Account Inbox (Cerria Post)**
   Every purchase transitions into a clean online store confirmation (Order Number `#CER-...`, live USD total, zero crypto jargon) and saves a downloadable receipt (`BoutiqueReceiptModal.tsx` + `src/lib/orderReceipt.ts`) directly into the player's CERRIA OS → Letters inbox with an optional Solscan explorer link.
3. **Rentable Commercial Lots, 3D Shop Buildings & Cerria NFT Marketplace**
   Players can rent city commercial plots (`LotRentalModal.tsx` + `api/shop-rent-quote.ts` with live CoinGecko fair pricing), erect custom 3D shop buildings with billboards, manage storefronts, and buy or sell tradable wearables and Collection Passes as visual NFT cards in Cerria Marketplace (`CerriaMarketplaceView.tsx`).
4. **Cerria DEX, xStocks Portfolio, Smart Money Inspector & 3-Second Pre-Swap Token Check**
   A consumer trading terminal (`DexMarketplaceModal.tsx`) combining real CoinGecko Onchain OHLCV candlesticks, live pool trades, verified Backed Finance xStocks (`TSLAx`, `NVDAx`, `AAPLx`, `SPYx`, `GOOGLx`, `MSTRx`), live SPL/Token-2022 portfolio tracking + Mainnet PnL/DEX Trades/Transfers analytics (`ConsumerWalletView.tsx`), a 1-click **Smart Money Wallet Inspector** (`SolanaWalletIntelDrawer.tsx`) powered by CoinGecko's Solana Onchain Wallets API (click any Live Swap trader or Top Token Holder to inspect all-time realized/unrealized PnL, win rate, holdings, and recent swaps), the official Jupiter Ultra Integrated Plugin (`JupiterIntegratedWidget.tsx`), and a 3-second plain-English Pre-Swap Token Check (`BUY` / `WATCH` / `AVOID` powered by `src/lib/tokenSafetyScore.ts`).
5. **CoinGecko Market Pulse Guild (Interactive OHLCV + GeckoTerminal Embed + Bull vs Bear Arena)**
   Located in the Block-NW Flagship District (`Lot N-01`, `CoinGeckoRwaPavilionModal.tsx`), featuring an interactive crosshair OHLCV candlestick chart (`15m / 1H / 4H / 1D`), a 1-click official GeckoTerminal TradingView embed, live multi-currency RWA feeds (`USD / IDR / MYR / EUR`), and 15-second on-chain Bull vs Bear wagers powered by Atomic Pay.
6. **Talk to NPC — Live CoinGecko-Grounded AI Concierges**
   Walk up and chat naturally with Hana, Kai, Nadia, and city residents (`CitizenDialogueModal.tsx` + `api/npc-agent.ts`). NPCs are grounded in live CoinGecko market data and can trigger in-game actions directly from conversation (opening Token Check, launching swaps, guiding districts, or starting daily missions).

| | |
|---|---|
| ![Solana x CoinGecko Collection Pass & Blinks](./docs/screenshots/07-collection-pass-blinks.jpg) | ![Talk to NPC — Hana AI Concierge](./docs/screenshots/08-talk-to-npc-hana.jpg) |
| ![Solana Pay Flagship Storefront Street Scene](./docs/screenshots/09-solana-pay-storefront.jpg) | ![Oasis Lake & Sakura Park](./docs/screenshots/10-oasis-lake-park.jpg) |

---

## In-Game Economy & Currency Guide

To stay accessible to everyday gamers while keeping real Solana settlement under the hood, Cerria uses a multi-currency model anchored to live CoinGecko pricing:

| Currency | Role & Anchor | How Players Get It | Where It Is Used |
|---|---|---|---|
| **RESPITE** | Primary commerce token (`1 RESPITE = $0.01 USD`) | Wallet top-up, Bull vs Bear Arena payouts, NFT sales, or auto-converted at checkout from `SOL` / `USDC` | Fashion Boutiques, 3D Shop Lot Rentals, Cerria NFT Marketplace, Real Estate, Scooters, Collection Pass, Bull vs Bear Arena |
| **SOL & USDC** | Native Solana assets (live CoinGecko USD rates) | Privy Embedded Wallet, Phantom/Solflare/Backpack, or scanning Solana Pay QR | Jupiter Ultra DEX swaps and Atomic Swap-and-Pay across every store and arena — players with `0 RESPITE` can buy or wager directly |
| **CerCoins** | Earned activity currency (in-game soft currency) | Glasshouse Cafe barista shifts, Harbor & Hidden Forest fishing, Kai's Fish Market, daily missions | Everyday city items, boutique essentials, snacks, and free-to-play progression |
| **CerBucks** | Starter & social currency (in-game soft currency) | Daily quests, city exploration, social activities | Casual town purchases, decor, and starter upgrades |

Every catalog and receipt displays clean USD pricing (`$0.25`, `$1.50`, etc.) alongside `RESPITE`. If a player has `0 RESPITE` but holds `SOL` or `USDC`, checkout automatically selects their available currency (or offers a Solana Pay QR code) and settles in `RESPITE` in a single flow.

---

## Quick Controls

| Input | Action |
|---|---|
| `W A S D` or click ground | Walk / click-to-walk around West Plaza and districts |
| `Shift` | Sprint |
| Drag mouse / scroll | Orbit and zoom camera |
| `F` or click world pin | Interact with shops, NPCs, lots, kiosks, and doors |
| Smartphone icon (bottom dock) | Open CERRIA OS (Wallet, Letters/Receipts, Token Check, Marketplace, Apartment) |

---

## What Was Built Starting December 1, 2026 (Long Tail Hackathon)

Cerria is an existing 3D social city web application (`Vite 8 + React 19 + Three.js + Supabase + Vercel`). Starting December 1, 2026, we built the following Solana + CoinGecko consumer commerce layer from the ground up:

- **End-to-End Solana Architecture & Wallet Cutover:** Full migration of authentication, wallets, balances, transactions, Solscan explorer receipts, self-contained serverless APIs (`api/`), and Supabase schema (`20261206_migrate_near_to_solana.sql` + `20261207_security_rls_hardening.sql`) with strict case-preserving Base58 validation (`bs58` + `@solana/kit`).
- **1-Click Privy Embedded Wallet, Wallet Standard & WebAuthn Passkey Lock:** Google sign-in via `@privy-io/react-auth/solana` alongside Phantom, Solflare, Bitget, OKX, and Backpack via `@solana/wallet-adapter-react` Wallet Standard (`src/lib/privyAuthBridge.tsx`, `src/components/SolanaWalletModal.tsx`), protected by optional WebAuthn biometric passkeys (`src/lib/walletPinLock.ts`).
- **Atomic Swap-and-Pay, Batch Bag & Boutique Receipts:** Unified checkout (`SolanaPayCheckoutModal.tsx`) with 5-minute CoinGecko USD rate lock, Smart Auto-Select (`RESPITE → USDC → SOL`), pure-TS Solana Pay QR (`src/lib/solanaPay.ts`), Solana Actions/Blinks v2.4 (`public/actions.json` + `api/actions/[kind].ts`), Batch Bag checkout (`ShopStorefrontTabletModal.tsx`), and persistent receipts in CERRIA OS → Letters (`BoutiqueReceiptModal.tsx`, `src/lib/orderReceipt.ts`).
- **3D Commercial Shop Buildings & Cerria Marketplace:** Rentable commercial lots (`LotRentalModal.tsx`, `api/shop-rent-quote.ts`) with placeable 3D shop buildings and custom billboards, plus visual NFT listing cards in Cerria Marketplace (`CerriaMarketplaceView.tsx`).
- **CoinGecko × Solana Flagship District (`Lot N-01` & `Lot N-02`):** CoinGecko Market Pulse Guild (`CoinGeckoRwaPavilionModal.tsx` with interactive OHLCV + GeckoTerminal embed, Bull vs Bear Arena wired to Atomic Pay, and USD/IDR/MYR/EUR RWA feed) and Solana Flagship Store (`SolanaFlagshipStoreModal.tsx` with Collection Pass minting & Blinks POS), plus West Plaza 3D Hero Cubes (`cerriaWestPlazaHeroCubesBuilder.ts`) and Hana's district flyover (`HanaDistrictFlyoverOverlay.tsx`).
- **CERRIA OS Consumer Apps, Smart Money Inspector & Jupiter Ultra Plugin:** Rotating CoinGecko Price Alerts (`CoinGeckoPriceAlertWidget.tsx`), 3-second Pre-Swap Token Check (`DexMarketplaceModal.tsx` + `src/lib/tokenSafetyScore.ts`), CoinGecko Solana Onchain Wallets API Smart Money Inspector (`SolanaWalletIntelDrawer.tsx` wired to Live Swaps traders & Top Token Holders), live SPL + Token-2022 + verified Backed Finance xStocks portfolio with Mainnet PnL, DEX Trades & Transfers analytics (`ConsumerWalletView.tsx`, `TokenLogo.tsx`), and official Jupiter Ultra Integrated Plugin (`JupiterIntegratedWidget.tsx`).
- **Node 22 Ed25519 Wallet Session Auth & Server-Authorized Sync:** Self-contained `/api/solana` router (`api/solana.ts`) verifying Ed25519 Sign-In With Solana challenges via native `node:crypto`, issuing HMAC-SHA256 session tokens, verifying on-chain Solana transfers (`getTransaction`) with anti-replay protection, and syncing profiles and house interiors to Supabase.
- **CoinGecko-Grounded AI Concierges & Daily Habit Loop:** Live server-cached Solana market grounding injected into `api/npc-agent.ts` (Hana, Kai, Nadia with `[[ACTION:open_token_check]]` and `[[ACTION:swap_sol_respite]]`), server-side CoinGecko fair pricing in `api/shop-rent-quote.ts`, and a repeatable daily mission (`check_market_pulse`).

---

## How CoinGecko API is Used

All CoinGecko requests flow through our self-contained serverless proxy `/api/coingecko` (`api/coingecko.ts`) and typed client (`src/lib/coingecko.ts`). API keys never touch the browser.

### Endpoint Matrix (`/api/coingecko?action=...`)

| Action | Upstream CoinGecko v3 / Onchain Endpoint | Tier | Cache (`s-maxage` / `swr`) | Consumer Feature Powered |
|---|---|---|---|---|
| `markets` | `GET /coins/markets?vs_currency=usd&ids=...&sparkline=true` | Demo + Pro | `30s / 60s` | CERRIA OS Solana Market Pulse widget (7d sparklines + Market Mood), Wallet USD rates |
| `simple_price` | `GET /simple/price?ids=solana,usd-coin&vs_currencies=usd` | Demo + Pro | `20s / 45s` | Checkout USD equivalents, `api/shop-rent-quote.ts`, `api/npc-agent.ts`, `api/actions/[kind].ts` |
| `token_prices` | `GET /onchain/simple/networks/solana/token_price/{addresses}` | Demo + Pro | `20s / 45s` | SPL token valuation in Wallet & Atomic Swap-and-Pay |
| `token` | `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | Demo + Pro | `30s / 60s` | Pre-Swap Token Check price, FDV, liquidity, volume, primary pool resolution |
| `token_info` | `GET /onchain/networks/solana/tokens/{address}/info` | Demo + Pro | `120s / 300s` | Security signals (`gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`, holder distribution) |
| `token_check` | Server aggregator (`token` + `token_info` + Pro `top_holders`) | Demo + Pro | `30s / 60s` | Single-request payload for Pre-Swap Token Check & `InGameWalletConfirmModal` |
| `ohlcv` | Pool OHLCV (`/pools/{pool}/ohlcv/{timeframe}`) on Demo; direct Token OHLCV optional on Pro | Demo + Pro | `30s / 60s` | Real Candlestick + Volume charts in `DexMarketplaceModal.tsx` & `BullBearTerminalCharts.tsx` (zero synthetic candles) |
| `pool_trades` | `GET /onchain/networks/solana/pools/{pool}/trades` | Demo + Pro | `15s / 30s` | Live Recent Trades table & Buy/Sell Pressure bar in DEX |
| `trending` | `GET /onchain/networks/solana/trending_pools?include=base_token` | Demo + Pro | `60s / 120s` | Long-tail trending token chips inside Token Check & Market Pulse Guild |
| `new_pools` | `GET /onchain/networks/solana/new_pools?include=base_token` | Demo + Pro | `60s / 120s` | Freshly launched Solana pools explorer in Token Check |
| `search` | `GET /onchain/search/pools?query={q}&network=solana` | Demo + Pro | `45s / 90s` | Search any Solana token by symbol, name, or Base58 mint in DEX & Token Check |
| `top_holders` | `GET /onchain/networks/solana/tokens/{address}/top_holders` | Pro / Analyst | `180s / 300s` | Enriched top-holder breakdown (Pro-gated; gracefully degraded on Demo with zero wasted quota) |
| `tokens_multi` | `GET /onchain/networks/solana/tokens/multi/{addresses}` | Demo + Pro | `30s / 60s` | Batch metadata, logos & pricing for verified Backed Finance xStocks & wallet holdings |
| `wallet_portfolio` | Solana RPC (`getBalance` + SPL + Token-2022) + CoinGecko `tokens/multi` & `token_price` | Demo + Pro | `20s / 45s` | Live `ConsumerWalletView.tsx` portfolio valuation, dust/low-liquidity filtering & 3 demo presets |
| `wallet_balances` | `GET /onchain/wallets/{address}/balances?networks=solana` | Pro / Analyst | `30s / 60s` | Mainnet Solana SPL portfolio valuation & holdings inside `SolanaWalletIntelDrawer.tsx` and `ConsumerWalletView.tsx` |
| `wallet_pnl` | `GET /onchain/wallets/{address}/pnl?networks=solana` | Pro / Analyst | `60s / 120s` | Realized & unrealized Solana PnL, win rate & per-token PnL breakdown for Smart Money inspection (Live Swaps traders & Top Holders) |
| `wallet_trades` | `GET /onchain/networks/solana/wallets/{address}/trades` | Pro / Analyst | `20s / 45s` | Recent Solana DEX swap history for inspected traders, top holders, and connected wallets |
| `wallet_transfers` | `GET /onchain/networks/solana/wallets/{address}/transfers` | Pro / Analyst | `30s / 60s` | Recent Solana token transfer feed (in/out) in `SolanaWalletIntelDrawer.tsx` & `ConsumerWalletView.tsx` |
| `token_logo` | Hardened raster image proxy (`coin-images.coingecko.com`, `assets.coingecko.com`, `static.geckoterminal.com`) | Demo + Pro | `24h` | CORS-free token & xStocks logos in `TokenLogo.tsx` (SVG-blocked, 512 KB cap, `nosniff`) |

### Reliability & Quota Protection
- **Demo vs. Pro Routing:** Switches between `api.coingecko.com` (`x-cg-demo-api-key`) and `pro-api.coingecko.com` (`x-cg-pro-api-key`) based on `COINGECKO_API_TIER`, with read-only keyless GeckoTerminal fallback for local evaluation without keys.
- **Anti-Waste Validation:** Every Solana mint and pool address is validated against case-preserving Base58 (`^[1-9A-HJ-NP-Za-km-z]{32,44}$`) before calling upstream.
- **Multi-Layer Caching & 429 Backoff:** Browser in-flight deduplication (`src/lib/coingecko.ts`) + Edge CDN `Cache-Control` + server LRU warm cache (200 entries) with 429 exponential backoff and graceful stale fallback.

---

## How Solana is Used

- **Embedded & External Wallets (`src/lib/privyAuthBridge.tsx`, `src/lib/solanaClient.ts`, `src/components/SolanaWalletModal.tsx`):** Privy v3 Embedded Solana Wallets auto-create a wallet on Google sign-in with zero seed phrase friction, alongside Phantom, Solflare, and Backpack via Wallet Standard with live SOL & USDC SPL balance polling.
- **Native Ed25519 Wallet Session Auth (`api/solana.ts`):** `GET /api/solana?action=auth_nonce&wallet=<Base58>` issues a 32-byte single-use challenge + HMAC token; `POST /api/solana { action: 'auth_verify' }` verifies the Ed25519 signature natively with Node 22 `node:crypto` and issues a 24-hour HMAC-SHA256 session token for profile and house sync.
- **On-Chain Verification & Anti-Replay (`api/solana.ts`, `src/lib/solanaTxVerification.ts`):** `POST /api/solana { action: 'verify_tx' }` inspects Solana `getTransaction` (`jsonParsed`, `maxSupportedTransactionVersion: 0`) for native SOL transfers, SPL USDC/token balance deltas, inner instructions, and `spl-memo` order IDs, enforced by a PostgreSQL partial unique index on `tx_signature`.
- **Jupiter Unified Swap Proxy (`api/solana.ts`):** Proxies `jupiter_quote`, `jupiter_swap`, and `jupiter_execute` to `https://api.jup.ag` with optional `JUPITER_API_KEY` and a `<= 300 bps` slippage cap.
- **Solana Pay & Solana Actions / Blinks (`src/lib/solanaPay.ts`, `public/actions.json`, `api/actions/[kind].ts`):** Generates spec-compliant `solana:<recipient>?amount=...&spl-token=...&memo=...` transfer URIs + pure-TS SVG QR codes, and serves Solana Actions v2.4 metadata (`GET`) and unsigned v0 wire transactions (`POST`) for `/api/actions/pay` and `/api/actions/listing` with `X-Action-Version: 2.4` and `X-Blockchain-Ids` CORS headers.
- **Solscan Receipts:** Every transaction, account, and token link opens on `https://solscan.io/...` (automatically appending `?cluster=devnet` when running on Devnet).

---

## Local Setup & `.env.example`

No secrets are committed to this repository. All configuration variables are documented in [`.env.example`](./.env.example).

### Prerequisites
- Node.js `>= 22` and `npm`

### Quick Start
1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/CettaC1716/Cerria_solana.git
   cd Cerria_solana
   npm install
   ```
2. Copy the environment template:
   ```bash
   cp .env.example .env.local
   ```
3. Configure optional keys in `.env.local` (the app boots cleanly even with blank optional keys in guest/local dev mode):
   - **Solana Cluster:** The live deployment at `cerrialife.app` runs on **Solana Devnet** so anyone can test transactions for free (while CoinGecko & GeckoTerminal feeds pull live Mainnet market data). To mirror the live deployment locally, configure:
     ```dotenv
     VITE_SOLANA_CLUSTER="devnet"
     VITE_SOLANA_RPC_URL="https://api.devnet.solana.com"
     VITE_SOLANA_WS_URL="wss://api.devnet.solana.com"
     VITE_SOLANA_USDC_MINT="4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"
     SOLANA_CLUSTER="devnet"
     SOLANA_RPC_URL="https://api.devnet.solana.com"
     ```
     Switch `VITE_SOLANA_CLUSTER="mainnet-beta"` and `SOLANA_CLUSTER="mainnet-beta"` (plus Mainnet RPC/USDC values) when targeting Mainnet.
   - **CoinGecko API:** Set `COINGECKO_API_KEY` and `COINGECKO_API_TIER="demo"` (or `"pro"` for Analyst Builder Kit).
   - **Privy Auth (optional):** Set `VITE_PRIVY_APP_ID` to enable Google Embedded Solana Wallets & Wallet Standard connectors (without it, Vite automatically stubs inactive Privy modules so the 3D city boots immediately).
   - **Supabase (optional):** Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and run the SQL migrations in `supabase/migrations/` in chronological order (`20261206` through `20261210`) in the Supabase SQL Editor.
   - **Jupiter & Server Signing (optional):** `JUPITER_API_KEY`, `SESSION_SIGNING_SECRET`, `SOLANA_TREASURY_WALLET`, `SOLANA_ATTESTER_PRIVATE_KEY`, `GEMINI_API_KEY`.
4. Start the local dev server (mounts `/api/coingecko`, `/api/solana`, `/api/actions/:kind`, `/api/live-ops`, and all NPC/commerce endpoints automatically):
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

### Verification Commands
```bash
npm run lint    # TypeScript type-check (tsc --noEmit)
npm test        # Full unit test suite (tsx --test)
npm run build   # Production Vite 8 bundle
```

---

## 3-Minute Demo Storyboard

| Time | Scene | Key Takeaway |
|---|---|---|
| **0:00 – 0:25** | Hero screen → Play Now → Continue with Google | Instant 3D life-sim city on Solana with Privy Embedded Wallet and zero seed phrase friction. |
| **0:25 – 1:05** | CERRIA OS Solana Market Pulse → Token Check | Paste any long-tail Solana mint or tap a trending pool for a 3-second plain-English safety verdict powered by CoinGecko Onchain. |
| **1:05 – 1:50** | Cerria DEX & CoinGecko Market Pulse Guild | Real CoinGecko OHLCV candlesticks, GeckoTerminal live chart, xStocks, Jupiter swap, and Bull vs Bear Arena with Atomic Pay. |
| **1:50 – 2:35** | 3D Shop Buildings, Boutique Batch Checkout & Marketplace | Live CoinGecko USD pricing, Atomic Swap-and-Pay (`SOL` / `USDC` / Solana Pay QR), editorial receipts in Letters, and 1-tap Solana Blinks. |
| **2:35 – 3:00** | Talk to NPC (Hana / Kai / Nadia) & Daily Mission | Everyday consumer habit loop with live CoinGecko-grounded AI residents. |

---

## Attribution

<p align="left">
  <a href="https://www.coingecko.com/en/api?utm_source=cerria&utm_medium=referral" target="_blank" rel="noopener noreferrer">
    <img src="./public/assets/branding/coingecko-logo.svg" alt="CoinGecko" height="28" />
  </a>
  &nbsp;&nbsp;
  <a href="https://www.geckoterminal.com?utm_source=cerria&utm_medium=referral" target="_blank" rel="noopener noreferrer">
    <img src="./public/assets/branding/geckoterminal-logo.svg" alt="GeckoTerminal" height="28" />
  </a>
</p>

- Market prices, 7-day sparklines, and ecosystem metrics are provided by [CoinGecko API](https://www.coingecko.com/en/api?utm_source=cerria&utm_medium=referral).
- On-chain Solana pool OHLCV, live trades, trending/new pools, and token security signals are provided by [GeckoTerminal · CoinGecko Onchain API](https://www.geckoterminal.com?utm_source=cerria&utm_medium=referral).
- All branding assets are self-hosted locally in `public/assets/branding/` (no external hotlinking).
