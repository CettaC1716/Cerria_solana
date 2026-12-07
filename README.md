# Cerria — 3D Social City on Solana Powered by CoinGecko Data

**A cel-shaded 3D social city on Solana where everyday players explore, customize homes, work cafe shifts, fish the harbor, check any Solana token's safety in 3 seconds on their in-game smartphone, trade on live CoinGecko Onchain charts via Jupiter, and share 1-tap Solana Blinks — with zero crypto jargon.**

> **Hackathon Track:** *Long Tail: A CoinGecko API Hackathon on Solana* — **Consumer Apps with CoinGecko Data**  
> **Live App URL:** `https://cerrialife.app`  
> **Official Announcement Trailer:** `https://x.com/CerriaLife/status/2128475650487132213`

---

## What Was Built Starting December 1, 2026 (Long Tail Hackathon)

Cerria is an existing 3D social city web application (`Vite 8 + React 19 + Three.js + Supabase + Vercel`). Starting **December 1, 2026**, we built the following new, clearly separated Solana + CoinGecko consumer product layer from the ground up:

- **End-to-End Solana Architecture & Wallet Cutover:** Full migration of authentication, wallets, balances, transactions, explorer receipts (`Solscan`), backend serverless APIs (`11` functions, within Vercel Hobby's `<= 12` cap), and Supabase schema (`20261206_migrate_near_to_solana.sql` + `20261207_security_rls_hardening.sql`) with strict case-preserving Base58 validation (`bs58` + `@solana/kit`).
- **1-Click Privy Embedded Solana Wallet, Wallet Standard & WebAuthn Passkey Lock:** Seamless Google sign-in via `@privy-io/react-auth/solana` alongside Phantom, Solflare, Bitget, OKX, and Backpack via official `@solana/wallet-adapter-react` Wallet Standard (`src/lib/privyAuthBridge.tsx`, `src/components/SolanaWalletModal.tsx`), protected by optional **WebAuthn Biometric Passkey** (`Face ID / Touch ID / Windows Hello`) for wallet unlock & tx confirmation (`src/lib/walletPinLock.ts`).
- **CERRIA OS Home Widget — *CoinGecko Rotating Price Alerts*:** Live rotating 8-token watchlist (`src/components/CoinGeckoPriceAlertWidget.tsx`) with 7-day sparklines, dip/surge alerts, and compliant clickable CoinGecko attribution.
- **CERRIA OS 1-Screen Consumer App — *Cerria DEX / Pre-Swap Token Check*:** Consumer-friendly token screener (`src/components/TokenCheckPhoneApp.tsx` + `src/lib/tokenSafetyScore.ts`) with live trending/new Solana pools, paste-any-mint lookup, and a 3-second plain-English verdict (`BUY` / `WATCH` / `AVOID` + safety bullets).
- **Consumer Wallet Portfolio (`SPL` + `Token-2022` + Verified `xStocks`) & Official Jupiter Ultra Plugin:** Overhauled `DexMarketplaceModal.tsx` with `ConsumerWalletView.tsx` (live holdings, 7-day OHLCV sparklines, 3 curated Mainnet demo wallet presets for instant judge evaluation), verified Backed Finance **xStocks** (`TSLAx`, `NVDAx`, `AAPLx`, `SPYx`, `GOOGLx`, `MSTRx`) with `TokenLogo.tsx` Solana Venn badge & hardened raster logo proxy, real CoinGecko Onchain OHLCV candlesticks, live pool trades, and official standalone **Jupiter Ultra Integrated Plugin** (`src/components/JupiterIntegratedWidget.tsx`).
- **3D CoinGecko × Solana Flagship District & West Plaza Hero Cubes:** Dedicated Block-NW Flagship Pavilions — **CoinGecko RWA Pavilion** (`Lot N-01`, `CoinGeckoRwaPavilionModal.tsx` with multi-currency USD/IDR/MYR/EUR live RWA feed & rooftop live ticker) and **Solana Flagship Store** (`Lot N-02`, `SolanaFlagshipStoreModal.tsx` with Solana Pay QR & Blinks POS), plus the West Plaza 3D Hero Cubes Monument (`cerriaWestPlazaHeroCubesBuilder.ts`) and Hana's interactive cinematic district flyover (`HanaDistrictFlyoverOverlay.tsx`).
- **Pay with Any Token, Solana Pay QR & 1-Tap Solana Blinks:** Transparent live CoinGecko USD equivalents across Wallet, Confirm Modal, Storefronts, Real Estate, Lot Rentals, and Harbor Fish Market; pure-TS Solana Pay URI + SVG QR generator (`src/lib/solanaPay.ts`); and compliant Solana Actions v2.1.3 endpoints (`public/actions.json` + `api/actions/[kind].ts`) shareable on `dial.to`.
- **Node 22 Ed25519 Wallet Session Auth & Server-Authorized Sync:** Self-contained `/api/solana` router (`api/solana.ts`) verifying Ed25519 Sign-In With Solana challenges via native `node:crypto`, issuing HMAC-SHA256 session tokens, verifying on-chain Solana transfers (`getTransaction`) with anti-replay protection, and securely syncing profiles & house interiors to Supabase.
- **CoinGecko-Grounded AI Concierges & Daily Habit Loop:** Live server-cached Solana market grounding injected into `api/npc-agent.ts` (`Hana`, `Kai`, `Nadia` with `[[ACTION:open_token_check]]` and `[[ACTION:swap_sol_respite]]`), server-side CoinGecko fair pricing in `api/shop-rent-quote.ts`, and a new daily repeatable mission `check_market_pulse` (*"Check Today's Solana Pulse"*).

---

## How CoinGecko API is Used

All CoinGecko requests flow through our hardened, self-contained serverless proxy **`/api/coingecko`** (`api/coingecko.ts`) and typed client (`src/lib/coingecko.ts`). API keys never touch the browser.

### Endpoint Matrix (`/api/coingecko?action=...`)

| Action | Upstream CoinGecko v3 / Onchain Endpoint | Tier | Cache (`s-maxage` / `swr`) | Consumer Feature Powered |
|---|---|---|---|---|
| `markets` | `GET /coins/markets?vs_currency=usd&ids=...&sparkline=true` | Demo + Pro | `30s / 60s` | CERRIA OS *Solana Market Pulse* widget (7d sparklines + Market Mood), Wallet USD rates |
| `simple_price` | `GET /simple/price?ids=solana,usd-coin&vs_currencies=usd` | Demo + Pro | `20s / 45s` | Checkout USD equivalents, `api/shop-rent-quote.ts`, `api/npc-agent.ts`, `api/actions/[kind].ts` |
| `token_prices` | `GET /onchain/simple/networks/solana/token_price/{addresses}` | Demo + Pro | `20s / 45s` | SPL token valuation in Wallet & *Pay with Any Token* |
| `token` | `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | Demo + Pro | `30s / 60s` | Pre-Swap Token Check price, FDV, liquidity, volume, primary pool resolution |
| `token_info` | `GET /onchain/networks/solana/tokens/{address}/info` | Demo + Pro | `120s / 300s` | Security signals (`gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`, holder distribution) |
| `token_check` | Server aggregator (`token` + `token_info` + Pro `top_holders`) | Demo + Pro | `30s / 60s` | Single-request payload for *Pre-Swap Token Check* & `InGameWalletConfirmModal` |
| `ohlcv` | Pool OHLCV (`/pools/{pool}/ohlcv/{timeframe}`) on Demo; direct Token OHLCV optional on Pro | Demo + Pro | `30s / 60s` | Real Candlestick + Volume charts in `DexMarketplaceModal.tsx` (**zero synthetic candles**) |
| `pool_trades` | `GET /onchain/networks/solana/pools/{pool}/trades` | Demo + Pro | `15s / 30s` | Live Recent Trades table & Buy/Sell Pressure bar in DEX |
| `trending` | `GET /onchain/networks/solana/trending_pools?include=base_token` | Demo + Pro | `60s / 120s` | Long-tail trending token chips inside *Token Check* |
| `new_pools` | `GET /onchain/networks/solana/new_pools?include=base_token` | Demo + Pro | `60s / 120s` | Freshly launched Solana pools explorer in *Token Check* |
| `search` | `GET /onchain/search/pools?query={q}&network=solana` | Demo + Pro | `45s / 90s` | Search any Solana token by symbol, name, or Base58 mint in DEX & *Token Check* |
| `top_holders` | `GET /onchain/networks/solana/tokens/{address}/top_holders` | **Pro / Analyst** | `180s / 300s` | Enriched top-holder breakdown (strictly Pro-gated; gracefully degraded on Demo with 0 wasted quota) |
| `tokens_multi` | `GET /onchain/networks/solana/tokens/multi/{addresses}` | Demo + Pro | `30s / 60s` | Batch metadata, logos & pricing for verified Backed Finance `xStocks` & wallet holdings |
| `wallet_portfolio` | Solana RPC (`getBalance` + SPL + Token-2022) + CoinGecko `tokens/multi` & `token_price` | Demo + Pro | `20s / 45s` | Live `ConsumerWalletView.tsx` portfolio valuation, dust/low-liquidity filtering & 3 demo presets |
| `token_logo` | Hardened raster image proxy (`coin-images.coingecko.com`, `assets.coingecko.com`, `static.geckoterminal.com`) | Demo + Pro | `24h` | Reliable CORS-free token & `xStocks` logos in `TokenLogo.tsx` (SVG-blocked, 512 KB cap, `nosniff`) |

### Reliability & Quota Protection
- **Strict Demo vs. Pro Routing:** Automatically switches between `api.coingecko.com` (`x-cg-demo-api-key`) and `pro-api.coingecko.com` (`x-cg-pro-api-key`, supporting the CoinGecko Analyst Builder Kit) based on `COINGECKO_API_TIER`, with read-only keyless GeckoTerminal fallback for local evaluation without keys.
- **Anti-Waste Validation:** Every Solana mint/pool is validated against case-preserving Base58 (`^[1-9A-HJ-NP-Za-km-z]{32,44}$`) before calling upstream.
- **Multi-Layer Caching & 429 Backoff:** Browser in-flight deduplication (`src/lib/coingecko.ts`) + Vercel Edge CDN `Cache-Control` + server LRU warm cache (200 entries) with 429 exponential backoff and graceful stale fallback.

---

## How Solana is Used

- **Embedded & External Wallets (`src/lib/privyAuthBridge.tsx`, `src/lib/solanaClient.ts`, `src/components/SolanaWalletModal.tsx`):**
  - **Privy v3 Embedded Solana Wallets** (`@privy-io/react-auth/solana`) auto-create a Solana wallet on Google login (`createOnLogin: 'users-without-wallets'`) — zero seed phrase friction.
  - **External Solana Wallets** (Phantom, Solflare, Backpack) connect via Wallet Standard and browser adapters with live SOL & USDC SPL balance polling via Solana JSON-RPC.
- **Native Ed25519 Wallet Session Auth (`api/solana.ts`):**
  - `GET /api/solana?action=auth_nonce&wallet=<Base58>` issues a 32-byte random single-use challenge + HMAC token.
  - `POST /api/solana { action: 'auth_verify' }` verifies the Ed25519 signature natively with Node 22 `node:crypto` (SPKI DER wrapping + case-preserving `bs58` decode) and issues a 24-hour HMAC-SHA256 session token for authenticated profile & house sync (`profile_sync`, `house_interior_sync`).
- **On-Chain Verification & Anti-Replay (`api/solana.ts`, `src/lib/solanaTxVerification.ts`):**
  - `POST /api/solana { action: 'verify_tx' }` inspects Solana `getTransaction` (`jsonParsed`, `maxSupportedTransactionVersion: 0`) for native SOL transfers, SPL USDC/token balance deltas, inner instructions, and `spl-memo` order IDs, enforced by a PostgreSQL partial unique index on `tx_signature`.
- **Jupiter Unified Swap Proxy (`api/solana.ts`):**
  - Proxies `jupiter_quote`, `jupiter_swap`, and `jupiter_execute` to unified `https://api.jup.ag` (with optional `JUPITER_API_KEY` and strict `<= 300 bps` slippage cap).
- **Solana Pay & Solana Actions / Blinks (`src/lib/solanaPay.ts`, `public/actions.json`, `api/actions/[kind].ts`):**
  - Builds spec-compliant `solana:<recipient>?amount=...&spl-token=...&memo=...` transfer URIs + pure-TS SVG QR codes.
  - Serves Solana Actions v2.1.3 metadata (`GET`) and real unsigned v0 Solana transfer+memo wire transactions via `@solana/kit` + `@solana-program/system` + `@solana-program/memo` (`POST`) for `/api/actions/pay` and `/api/actions/listing`, with full `X-Action-Version: 2.1.3` and `X-Blockchain-Ids` CORS headers in `vercel.json`.
- **Solscan Receipts & Vercel Hobby Budget:**
  - All transaction, account, and token links open on `https://solscan.io/...` (automatically appending `?cluster=devnet` when running on Devnet).
  - Consolidated into exactly **11** routable Vercel serverless functions (`<= 12` Hobby plan limit), all 100% self-contained with zero `../src/` imports.

---

## Local Setup & `.env.example`

No secrets are committed to this repository. Everything needed to run locally is documented in [`.env.example`](./.env.example).

### Prerequisites
- **Node.js `>= 22`** and `npm`

### Quick Start
1. Clone the repository and install dependencies:
   ```bash
   git clone <REPO_URL>
   cd Cerria-Solana
   npm install
   ```
2. Copy the environment template:
   ```bash
   cp .env.example .env.local
   ```
3. Configure optional keys in `.env.local` (the app boots cleanly even with blank optional keys in guest/local dev mode):
   - **CoinGecko API:** Set `COINGECKO_API_KEY` and `COINGECKO_API_TIER="demo"` (or `"pro"` for Analyst Builder Kit).
   - **Solana Cluster:** Defaults to `mainnet-beta` (`VITE_SOLANA_CLUSTER="mainnet-beta"`). For free Devnet testing, set:
     ```dotenv
     VITE_SOLANA_CLUSTER="devnet"
     VITE_SOLANA_RPC_URL="https://api.devnet.solana.com"
     VITE_SOLANA_WS_URL="wss://api.devnet.solana.com"
     VITE_SOLANA_USDC_MINT="4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"
     SOLANA_RPC_URL="https://api.devnet.solana.com"
     ```
   - **Privy Auth (optional):** Set `VITE_PRIVY_APP_ID` to enable live Google Embedded Solana Wallets & Wallet Standard connectors (in dev mode without `VITE_PRIVY_APP_ID`, Vite automatically stubs inactive Privy modules so the 3D city still boots instantly).
   - **Supabase (optional):** Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and run `supabase/migrations/20261206_migrate_near_to_solana.sql` in the Supabase SQL Editor.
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

## Screenshots & 3-Minute Demo Flow

> *Capture and commit 2–4 screenshots or GIFs under `docs/screenshots/` before final submission:*
> 1. `![Hero & 1-Click Solana Onboarding](./docs/screenshots/01-hero-solana-onboarding.png)` — *Cel-shaded Cerria hero screen with Solana + Powered by CoinGecko emblem and 1-click Google Embedded Solana Wallet onboarding.*
> 2. `![CERRIA OS Solana Pulse & Pre-Swap Token Check](./docs/screenshots/02-cerria-os-token-check.png)` — *In-game smartphone showing the 7d sparkline Solana Pulse widget and the 3-second plain-English Token Check safety card.*
> 3. `![Plaza DEX Live CoinGecko OHLCV & Jupiter Swap](./docs/screenshots/03-plaza-dex-ohlcv-jupiter.png)` — *Real CoinGecko Onchain candlestick chart, live pool trades, buy pressure bar, and Jupiter two-way swap.*
> 4. `![Pay with Any Token & Solana Blinks](./docs/screenshots/04-pay-with-any-token-blink.png)` — *Transparent CoinGecko USD checkout confirmation (`< $0.001` Solana fee) and 1-tap `dial.to` Solana Blink preview.*

### 3-Minute Demo Storyboard
| Time | Scene | Key Takeaway |
|---|---|---|
| **0:00 – 0:25** | Hero screen → `PLAY NOW` → `Continue with Google` | Instant 3D social city on Solana with Privy Embedded Wallet — zero seed phrase friction. |
| **0:25 – 1:05** | CERRIA OS *Solana Market Pulse* → *Token Check* app | Paste any long-tail Solana mint or tap a trending pool → 3-second plain-English safety verdict powered by CoinGecko Onchain. |
| **1:05 – 1:50** | Tap `"Open in DEX"` → Live OHLCV + Jupiter Swap | Real CoinGecko candlesticks & trades paired with real Jupiter execution and Solscan receipt. |
| **1:50 – 2:35** | Storefront / Lot Rent / Harbor Fish Market checkout | Live CoinGecko USD pricing, *Pay with Any Token* (`< $0.001` fee), and 1-tap *Share Blink* preview on `dial.to`. |
| **2:35 – 3:00** | Daily Mission *"Check Today's Solana Pulse"* + AI Concierge | Everyday consumer habit loop + live CoinGecko-grounded NPC guide with zero jargon. |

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

- Market prices, 7-day sparklines, and ecosystem metrics are provided by [**CoinGecko API**](https://www.coingecko.com/en/api?utm_source=cerria&utm_medium=referral).
- On-chain Solana pool OHLCV, live trades, trending/new pools, and token security signals are provided by [**GeckoTerminal · CoinGecko Onchain API**](https://www.geckoterminal.com?utm_source=cerria&utm_medium=referral).
- All branding assets are self-hosted locally in `public/assets/branding/` (no external hotlinking).

---

## Documentation
- [Solana + CoinGecko Full-Stack Architecture Blueprint](./docs/SOLANA_COINGECKO_ARCHITECTURE_PLAN.md)
- [Live-Ops & Solana Security Architecture](./docs/LIVE_OPS_AND_SECURITY_ARCHITECTURE.md)
