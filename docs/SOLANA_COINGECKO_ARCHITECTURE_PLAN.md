# Cerria on Solana + CoinGecko API — Rencana Arsitektur Full-Stack End-to-End

> **Dokumen Arsitektur Teknis (Architecture Blueprint)**  
> **Repositori:** `/Users/rakyaninukertapati/antigravity/Cerria-Solana`  
> **Target Hackathon:** *Long Tail: A CoinGecko API Hackathon on Solana* — Track Utama: **Consumer Apps with CoinGecko Data** (`https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data`)  
> **Status:** Fase Perencanaan Arsitektur Penuh (Read-Only Planning — belum mengubah kode sumber)

---

## Daftar Isi

1. [Ringkasan Eksekutif & Keselarasan Hackathon](#1-ringkasan-eksekutif--keselarasan-hackathon)
2. [Strategi Multi-Track & Integrasi AI Agents (NPC + CoinGecko MCP/Data)](#2-strategi-multi-track--integrasi-ai-agents-npc--coingecko-mcpdata)
3. [Inventaris & Peta Penggantian NEAR → Solana (End-to-End)](#3-inventaris--peta-penggantian-near--solana-end-to-end)
4. [Arsitektur Integrasi CoinGecko API & Developer Resources](#4-arsitektur-integrasi-coingecko-api--developer-resources)
5. [Arsitektur Frontend UI/UX (Memanfaatkan Fitur Existing Game)](#5-arsitektur-frontend-uiux-memanfaatkan-fitur-existing-game)
6. [Arsitektur Backend, Keamanan & Database](#6-arsitektur-backend-keamanan--database)
7. [Roadmap Implementasi Bertahap & Strategi Verifikasi](#7-roadmap-implementasi-bertahap--strategi-verifikasi)

---

## 1. Ringkasan Eksekutif & Keselarasan Hackathon

### 1.1 Visi Produk & Transformasi
**Cerria** adalah kota sosial 3D *cel-shaded* berbasis web (`Vite 8 + React 19 + Three.js + Supabase + Vercel`) dengan fitur lengkap: eksplorasi kota, rumah pribadi 3D, kafe & toko komersial, pasar ikan pelabuhan, *smartphone* dalam game (**CERRIA OS**), serta **DEX & Marketplace** di Plaza. Saat ini repositori masih menyimpan dependensi lama **NEAR Protocol** (`nearClient.ts`, `NEP-141/171/245/413`, `*.buddiesblitz.testnet`, `market.buddiesblitz.testnet`) serta *stub* sementara yang menonaktifkan SDK Solana di `vite.config.ts` dan Privy embedded Solana wallet di `src/lib/privyAuthBridge.tsx`.

Rencana ini merancang migrasi **100% bersih NEAR → Solana** sekaligus menjadikan **CoinGecko API v3 + Onchain (GeckoTerminal) Long-Tail Data** sebagai mesin utama pengalaman konsumen di Cerria — **tanpa membuat dashboard rumit 10-tab** dan **tanpa jargon kripto** di layar pemain. Seluruh komputasi kompleks (cek likuiditas pool, keamanan *mint/freeze authority*, konsentrasi *holder*, routing swap Jupiter, konversi harga USD *real-time*) dijalankan di balik layar, sementara pemain mendapatkan jawaban sederhana, jelas, dan langsung bisa dipakai sehari-hari di dalam permukaan game yang sudah ada.

### 1.2 Keselarasan dengan Kriteria Penjurian Superteam Earn
Track **Consumer Apps with CoinGecko Data** (hadiah 1st `$3,000 USDC + 1-yr CoinGecko Lite`, 2nd `$2,000 USDC + 1-yr Lite`, 3rd `$1,250 USDC + 1-yr Lite`, 4th–5th `1-yr Analyst`; periode bangun **1–15 Desember 2026**, pengumuman pemenang **22 Desember 2026**) menilai melalui **5 lensa utama**:

| Lensa Penjurian | Tuntutan Hackathon | Implementasi Konkret di Cerria |
|---|---|---|
| **1. Usefulness** | Memecahkan masalah nyata pengguna sehari-hari dengan kegunaan berulang. | (a) **Pre-Swap Token Check** 3 detik di CERRIA OS *Smartphone* untuk mengecek keamanan & likuiditas token *long-tail* Solana sebelum membeli; (b) **Pay with Any Token** via Solana Pay + Jupiter saat belanja item/sewa toko/isi saldo *in-game* dengan harga USD yang transparan; (c) Misi harian `Check Today's Solana Pulse` untuk kebiasaan harian. |
| **2. CoinGecko Data at Work** | Data CoinGecko menjadi penggerak inti UX/fungsionalitas (bukan tempelan dekoratif). | Menggerakkan **6 permukaan aktif**: (1) Widget *Solana Market Pulse* (sparkline 7d + *Market Mood*), (2) Aplikasi *Pre-Swap Token Check* (`gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`, `reserveUsd`, *holder distribution*), (3) *Candlestick OHLCV*, *buy pressure*, dan *live trades* asli di `DexMarketplaceModal`, (4) Harga USD *real-time* di Wallet & *Confirm Modal*, (5) *Server-side fair pricing quote* sewa lot toko di `api/shop-rent-quote.ts`, dan (6) *Grounding* data pasar *live* di AI Concierge (`api/npc-agent.ts`). |
| **3. Execution** | Berjalan mulus *end-to-end*; juri mudah menjalankan lewat `README.md`. | Proxy serverless `/api/coingecko` terpasang di Vercel & *dev middleware* Vite, *graceful degradation* otomatis antara Demo key & Analyst/Pro key, validasi *server-side* via Solana RPC (zero hasil palsu/fabrikasi), serta *unit test* + *build* hijau. |
| **4. Solana Integration** | Penggunaan Solana yang bermakna (wallet, *tx signing*, pembayaran, *onchain data*, Actions/Blinks). | **Privy v3 Embedded Solana Wallet** (login Google tanpa *seed phrase*) + **External Solana Wallets** (Phantom/Solflare/Backpack via Wallet Standard), **Ed25519 message signing** (`useSignMessage`) untuk sesi & otorisasi, **Jupiter Swap API v1 / Ultra API** untuk swap token Solana & *Pay with Any Token* → USDC settlement, **Solana Pay** (`@solana/pay`), **Solana Actions & Blinks** (`public/actions.json` + `/api/actions/*` bisa dibagikan ke `dial.to`), serta tautan transaksi **Solscan**. |
| **5. Design & Demo** | UX bersih bebas jargon + cerita produk ringkas dan jelas (video ≤ 3 menit). | Mempertahankan estetika *cel-shaded* CERRIA OS yang ramah konsumen; menyederhanakan sinyal onchain menjadi lencana bahasa manusia (*"Easy to trade" / "Thin market" / "Very risky"*); *storyboard* demo 3 menit yang fokus pada *end-to-end user flow*. |

### 1.3 Aturan Proyek Existing, Atribusi & Daftar Periksa Submission Wajib
- **Aturan Existing Project (WAJIB dipatuhi):** Karena Cerria adalah proyek yang sudah ada sebelumnya, **wajib** menyertakan bagian eksplisit di `README.md` berjudul **"What Was Built Starting December 1, 2026 (Long Tail Hackathon)"** yang merinci fitur baru dan terpisah (migrasi penuh NEAR → Solana, CERRIA OS Pre-Swap Token Check, integrasi CoinGecko Onchain OHLCV/Security/Trending, Jupiter Swap + Pay with Any Token, Solana Actions/Blinks, dan *grounding* CoinGecko pada AI Concierge).
- **Aturan Diskualifikasi (Zero Tolerance):**
  - Dilarang keras meng-commit API key (`COINGECKO_API_KEY`, `JUPITER_API_KEY`, *private key* signer, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`) ke Git.
  - Dilarang memalsukan data *on-chain* atau hasil *backend* (seluruh candle DEX, harga USD, keamanan token, dan verifikasi transaksi Solana harus asli dari CoinGecko & Solana RPC).
- **Aturan Atribusi CoinGecko & GeckoTerminal (WAJIB):**
  - Setiap tampilan data pasar/harga menampilkan *"Data provided by CoinGecko"* atau *"Powered by CoinGecko API"* disertai aset logo resmi lokal (diunduh ke `public/assets/branding/`, **tanpa hotlinking**) yang tertaut ke `https://www.coingecko.com/en/api?utm_source=cerria&utm_medium=referral`.
  - Setiap tampilan data *on-chain*/pool/DEX menampilkan *"On-chain data provided by GeckoTerminal"* atau *"Powered by CoinGecko API"* disertai logo lokal resmi tertaut ke `https://www.geckoterminal.com?utm_source=cerria&utm_medium=referral` atau `https://www.coingecko.com/en/api`.
- **Mandatory Submission Checklist:**
  1. URL aplikasi/demo *live* (Vercel production).
  2. Repositori GitHub publik (bersih dari kunci rahasia).
  3. Video demo **≤ 3 menit** (YouTube, Loom, atau X; dapat diakses publik).
  4. `README.md` lengkap: panduan setup lokal, `.env.example` (tanpa kunci asli), bagian **"How CoinGecko API is used"**, bagian **"How Solana is used"**, bagian **"Built Starting Dec 1, 2026"**, serta **2–4 screenshot atau GIF**.
  5. Kepatuhan atribusi CoinGecko & GeckoTerminal di seluruh permukaan data.

---

## 2. Strategi Multi-Track & Integrasi AI Agents (NPC + CoinGecko MCP/Data)

### 2.1 Aturan Resmi Multi-Track (`https://superteam.fun/earn/hackathon/long-tail`)
Berdasarkan verifikasi aturan resmi hackathon **Long Tail** ($125K+ total hadiah, 5 track, 25 pemenang):
- **Aturan Ketat — *"One project, one track"*:** Satu tim **BOLEH** mendaftar di beberapa track dan menang di lebih dari satu track (maksimal **1 kemenangan per track**), **HANYA JIKA mengirimkan PROYEK YANG BERBEDA di setiap track**.
- **Larangan Tegas:** **TIDAK BOLEH** mengirimkan repositori/proyek Cerria yang sama ke track *Consumer Apps* sekaligus *AI Agents*. Melanggar aturan ini berisiko diskualifikasi.

### 2.2 Matriks Kecocokan 5 Track Long Tail untuk Cerria

| Track Long Tail | Hadiah Utama (1st–3rd + 4th–5th) | Kecocokan Cerria | Analisis Teknis & Produk |
|---|---|---|---|
| **1. Consumer Apps with CoinGecko Data** | `$3k / $2k / $1.25k USDC` + 1-yr Lite; 4th–5th 1-yr Analyst | **9.5 / 10 (PRIMARY)** | Paling alami: kota sosial 3D, *smartphone* CERRIA OS, *Pre-Swap Token Check* 1-layar, *Pay with Any Token* via Solana Pay/Jupiter, Blinks, dan UX bebas jargon. |
| **2. AI Agents with CoinGecko Data** | Sama (`$3k / $2k / $1.25k USDC` + 1-yr Lite; 4th–5th Analyst) | **8.0 / 10 (HANYA VIA REPO TERPISAH)** | Cerria sudah punya backend AI NPC nyata (`api/npc-agent.ts` + *autonomous treasury agent* `api/npc-trade.ts`). Jika diperkaya CoinGecko MCP/REST & eksekusi Solana, sangat cocok — **namun WAJIB dipisah menjadi produk & repositori mandiri** agar patuh aturan *"different project in each track"*. |
| **3. Trading & Financial Markets** | Sama | **5.5 / 10** | Punya `DexMarketplaceModal`, tapi Cerria bukan *pro trading bot / LP planner / backtester*. |
| **4. Analytics, Data & Media** | Sama | **4.0 / 10** | Cerria adalah aplikasi konsumen interaktif, bukan platform dashboard analitik atau media riset. |
| **5. Solana Mobile (Seeker)** | `$3k / $2k / $1.25k USDC` + Seeker devices + Analyst | **2.0 / 10** | Membutuhkan aplikasi Android *native* dengan fitur perangkat keras Seeker (NFC/kamera/dApp Store); Cerria adalah *web app* Vite/React/Three.js. |

### 2.3 Audit Backend AI NPC Existing di Cerria
1. **`api/npc-agent.ts` (618 baris):** *Multilingual AI Concierge* berbasis Gemini (`gemini-3.5-flash-lite`) untuk **Hana**, **Kai**, dan **Nadia**.
   - Sudah mendukung *structured action tags* (`[[ACTION:exchange_cerbuck_cercoin|...]]`, `[[ACTION:swap_near_respite|...]]`, `[[ACTION:buy_house|...]]`, `[[ACTION:buy_item|...]]`, `[[ACTION:teleport_places|...]]`) dan mode negosiasi JSON berbatas *envelope* (`tradeContext`) di mana server menjepit harga agar LLM tidak pernah berhalusinasi di luar batas valuasi.
   - *Gap saat ini:* Masih memakai `playerNearAccount`, `nearBalance`, `swap_near_respite`, kurs tetap `1 NEAR = 400 RESPITE`, dan belum mendapat *grounding* data CoinGecko.
2. **`api/npc-chat.ts` (1.940 baris):** Obrolan sosial untuk 8 NPC (`hana`, `kai`, `mira`, `nadia`, `tari`, `bima`, `kenji`, `raka`) dengan *closeness band*, *emotion tags*, dan *world actions*. Persona NPC secara tegas melarang jargon kripto/keuangan dalam percakapan kasual — **aturan ini tetap dipertahankan** demi UX konsumen yang hangat.
3. **`api/npc-trade.ts` (844 baris):** **Autonomous Server-Side AI Treasury Agent (`Kai`)** dengan *private key* terisolasi (`KAI_TRADE_PRIVATE_KEY`), verifikasi *on-chain* deterministik (`create_session` + `execute`), pengaman risiko ketat (`CAPS`: `perTx: 250`, `daily: 1000`, `reserveFloor: 500`, `playerDailyShare: 0.4`, *circuit breaker* `breakerDropPct: 0.1`, `profitLockPct: 0.5`, batas stok spesies/rarity), serta *ledger* Supabase (`cerria_trade_sessions`, `cerria_npc_treasury`). Saat ini mengeksekusi transaksi NEAR Borsh (`broadcastKaiBuy`) dan siap dimigrasikan ke eksekusi **Solana SPL/Ed25519**.

### 2.4 Rekomendasi Strategi Multi-Track (Patuh Aturan)
- **Opsi 1 — Fokus Utama (Wajib): Submit Cerria ke Track *Consumer Apps with CoinGecko Data***
  - Melakukan migrasi penuh NEAR → Solana + CoinGecko API pada seluruh repositori `Cerria-Solana`.
  - Di dalam Cerria, `api/npc-agent.ts` tetap di-upgrade agar menerima *snapshot* pasar Solana CoinGecko *live* (harga SOL/USDC, *top mover*, status *Market Mood*) dan *action tag* baru `[[ACTION:swap_sol_respite|...]]` + `[[ACTION:open_token_check|<mint>]]`, sementara `api/npc-trade.ts` dimigrasikan ke *Solana autonomous treasury execution*. Peningkatan ini memperkuat nilai produk di track **Consumer Apps** tanpa melanggar aturan multi-track.
- **Opsi 2 — Ekspansi Multi-Track Opsional (2x Peluang Hadiah, Patuh Aturan): Proyek Mandiri Terpisah untuk Track *AI Agents with CoinGecko Data***
  - Jika tim ingin bersaing di **kedua track sekaligus** (potensi hingga `$6,000 USDC + 2x 1-yr Lite`), bangun **produk AI Agent terpisah di repositori GitHub publik baru, URL deploy baru, dan video demo 3 menit terpisah** — misalnya **"Cerria Market Scout & Kai Autonomous Treasury Agent"**:
    - Fokus murni pada agen AI riset token (*Token Due Diligence* & *"Why did it move?"* dengan sitasi data CoinGecko *live*, nol halusinasi angka) dan agen *Autonomous Treasury Rebalancer* berpagar risiko (`CAPS` + *circuit breaker*) yang mengeksekusi proposal swap Jupiter di Solana.
    - Terhubung langsung ke **CoinGecko Remote MCP** (`https://mcp.api.coingecko.com/mcp` atau `https://mcp.pro-api.coingecko.com/mcp`) + **CoinGecko Docs MCP** (`https://docs.coingecko.com/mcp`) + CoinGecko Agent Skill.
    - **Penting:** Bukan *fork*/salinan game 3D Cerria, melainkan aplikasi agen AI mandiri agar 100% mematuhi aturan *"different project in each track"*.

---

## 3. Inventaris & Peta Penggantian NEAR → Solana (End-to-End)

### 3.0 Perbaikan Kritis Pre-Existing Breakages (Harus Diselesaikan Pertama)
Audit kode menemukan 6 kerusakan/celah pra-migrasi yang wajib ditutup terlebih dahulu agar *build*, *dev runtime*, dan *deploy* Vercel Hobby Solana tidak patah:
1. **Stub SDK Solana & Stub Privy Dev di `vite.config.ts:29-88`:**
   - `privyUnusedOptionalPeerStubPlugin` (`L29-76`) saat ini menimpa `@solana-program/system`, `@solana-program/token`, `@solana-program/memo`, dan `@solana/kit` dengan *virtual no-op module*. **Aksi:** Hapus keempat *stub* Solana tersebut setelah paket asli diinstal di `package.json` (pertahankan hanya `@stripe/stripe-js` jika tidak dipakai).
   - Blok `if (options.stubInactivePrivyInDev)` (`L78-88`, aktif saat `!hasValidPrivyAppId` di `npm run dev`) saat ini hanya men-stub `@privy-io/react-auth`. Begitu `privyAuthBridge.tsx` mengimpor subpath Solana secara dinamis, **wajib menambahkan stub untuk `'@privy-io/react-auth/solana'`** di blok yang sama agar *dev mode* tanpa `VITE_PRIVY_APP_ID` tetap berjalan bersih.
2. **Privy Embedded Solana Wallet Mati di `src/lib/privyAuthBridge.tsx:140-159`:** `embeddedWallets.solana.createOnLogin: 'off'` dan `walletList: []`. **Aksi:** Aktifkan `'users-without-wallets'`, `appearance.walletChainType: 'solana-only'`, dan `externalWallets.solana.connectors = toSolanaWalletConnectors({ shouldAutoConnect: true })`.
3. **Sisa NEAR Mati & Celah Vite Dev Runtime (`vite.config.ts` & `src/lib/nearClient.ts`):**
   - `vite.config.ts:267, 288-290, 303, 307` mengaktifkan `optimizeDeps.noDiscovery: true` sambil masih menyertakan `'@hot-labs/near-connect'` (sudah dihapus dari `package.json`) di `optimizeDeps.include` serta `/@hot-labs/` dan `/borsh/` di `manualChunks`. **Aksi:** Hapus `@hot-labs/near-connect` & `/borsh/`, lalu **eksplisit daftarkan** `'@solana/kit'`, `'@solana-program/system'`, `'@solana-program/token'`, `'@solana-program/memo'`, `'bs58'`, dan (kondisional saat `hasValidPrivyAppId`) `'@privy-io/react-auth/solana'` ke `optimizeDeps.include` agar *pre-bundling* dev tidak gagal saat `noDiscovery: true`.
   - `vite.config.ts:229-232` saat ini **hanya** menyalin `GEMINI_API_KEY` dari `loadEnv` ke `process.env`. **Aksi:** Salin seluruh variabel lingkungan server (`COINGECKO_API_KEY`, `COINGECKO_API_TIER`, `JUPITER_API_KEY`, `SOLANA_RPC_URL`, `SOLANA_TREASURY_WALLET`, `SOLANA_ATTESTER_PRIVATE_KEY`, `KAI_SOLANA_PRIVATE_KEY`, `WARDROBE_SIGNING_SECRET`, `SESSION_SIGNING_SECRET`, `SUPER_ADMIN_WALLET`, `SUPER_ADMIN_API_KEY`, `LIVE_OPS_ADMIN_EMAILS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) dari `loadEnv` ke `process.env` jika belum terisi agar *middleware* lokal `/api/coingecko`, `/api/solana`, `/api/live-ops`, dll. tidak menerima `undefined`.
   - `src/lib/nearClient.ts:1284` menyetel `const mod = (null as any)` lalu membaca `mod.NearConnector` (`TypeError` saat *runtime*) serta memanggil `/api/near-relayer` (`L393,1949,2332,2501,2658`) dan `/api/near-auth` (`L1485,1527`) yang sudah tidak ada di `api/`.
   - `vite.config.ts:109-226` (`nearSubAccountRelayerDevPlugin`) belum me-mount `/api/coingecko` maupun `/api/live-ops` di *dev server* Vite lokal.
4. **Batas 12 Serverless Function di Vercel Hobby (`api/`):** Repositori saat ini sudah memiliki **10** berkas routable di `api/`, termasuk `api/remote-assets-proxy.ts` yang hanya mengembalikan `404` di Vercel (`L321-323`) dan murni dipakai oleh *middleware* dev/preview Vite. **Aksi:** Ganti nama `api/remote-assets-proxy.ts` → `api/_remote-assets-proxy.ts` (perbarui impor `vite.config.ts:10`) sehingga slot eksisting turun menjadi **9**, lalu konsolidasikan seluruh endpoint baru Solana menjadi **2** fungsi saja (`api/solana.ts` + `api/actions/[kind].ts`) → total **11 fungsi serverless (`<= 12`)**.
5. **Ekstraksi Helper Netral `resolveApiUrl`:** `resolveApiUrl` (`src/lib/nearClient.ts:350`) diimpor oleh modul non-NEAR: `src/lib/cityFeedService.ts:2`, `src/lib/liveOpsConfig.ts:1`, `src/game/npcTextChat.ts:26`, `src/game/shopRentalClient.ts:5`. **Aksi:** Pindahkan ke `src/lib/apiUrl.ts` sebelum menghapus `src/lib/nearClient.ts`.
6. **Case-Sensitivity Alamat Base58 Solana:** Alamat Solana (*Base58*, 32–44 karakter, *case-sensitive*) akan **rusak** jika dipaksa `.toLowerCase()`. Audit menemukan `.toLowerCase()` / regex huruf kecil di:
   - `src/lib/supabaseClient.ts` (`sanitizeAccountId`, `L1893, 2139-2141, 2266`, dll.)
   - `api/city-feed.ts:324, 326` (`.toLowerCase()` di L324 **dan** regex `/^[a-z0-9._-]+$/` di L326)
   - `api/shop-rent-quote.ts:67,69` (`SUPER_ADMIN_WALLET` & `actorWallet` `.toLowerCase()`)
   - **Aksi:** Gunakan validator Base58 *case-preserving* (`SOLANA_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/`) di seluruh *frontend*, *backend*, dan *database*.

### 3.1 Peta Penggantian per Lapisan (Layer-by-Layer)

#### Lapisan A — Frontend UI & Branding
| File & Baris Saat Ini | Remnant NEAR | Pengganti Solana + CoinGecko |
|---|---|---|
| `index.html:8,10`, `metadata.json:3`, `src/lib/cerriaBrand.ts:16-17,51-54` | `"on NEAR Protocol"`, `CERRIA_LOAD_BEARING_INVARIANTS.nearAccounts` (`market.buddiesblitz.testnet`, `buddiesblitz-master.testnet`) | Ubah deskripsi resmi ke `"Cerria is a cel-shaded 3D social city on Solana powered by CoinGecko data..."` (sinkron di 3 file agar `cerriaBrand.test.ts` lolos); ganti `nearAccounts` → `solanaAccounts` (`treasuryWallet`, `respiteMint`, `usdcMint`). |
| `src/assets/nearProtocolLogoDataUri.ts` + `src/App.tsx:4,12711-12765` | `NEAR_PROTOCOL_LOGO_DATA_URI` di pelat bawah emblem Hero | Ganti dengan `src/assets/solanaBrandAssets.ts` (mark & wordmark Solana lokal) + lencana kecil *"Powered by CoinGecko"* lokal di footer/hero. |
| `src/App.tsx:4708-4724,13089-13105,19483` & `src/components/SmartphoneOsModal.tsx:484` | `"Have a NEAR wallet? Connect it here"`, `data-open-near-wallet-selector-start-btn`, `"NEAR Wallet"`, badge `"NEAR"` | `"Connect a Solana Wallet"` (Phantom, Solflare, Backpack) + `data-open-solana-wallet-selector-start-btn` + badge `"SOLANA"`. |
| `src/components/WalletCurrencyCardStack.tsx:39-43,107-112,321-370` | `WALLET_CARD_THEMES.NEAR`, `OFFICIAL_NEAR_N_PATH` | `WALLET_CARD_THEMES.SOL` (dan sub-bar/kartu `USDC`) dengan emblem SVG Solana asli + estimasi USD CoinGecko. |
| `src/components/HanaTesterPassCard.tsx:314-317,356-359` | `1.5 NEAR`, prop `amountNear` | `amountSol` / `amountUsdc` (mis. `0.05 SOL` / `$5 USDC Starter Pass`). |
| `src/components/CityTransitKioskModal.tsx:565` | `"NEAR / RESPITE"` | `"SOLANA / RESPITE"` (meluncurkan `DexMarketplaceModal` berbasis CoinGecko). |
| `src/components/LotRentalModal.tsx:44,382,888` | `NEAR_CONFIG.marketContractId`, `"Connect a NEAR wallet or Citizen Subaccount"` | `SOLANA_CONFIG.treasuryWallet`, `"Sign in with Google or connect a Solana wallet"`. |
| `src/components/UrbanScooterShowroomModal.tsx:14,27,183-186,557` | `getNearBlocksNftTokenUrl`, `NEAR_CONFIG`, `"on NEAR Explorer"` | `getSolscanTokenUrl` / `getSolscanAccountUrl`, `SOLANA_CONFIG`, `"on Solscan"`. |
| `src/components/RealEstateCatalogModal.tsx` (`L31-38,114,127,570-611,1031,1174-1176,1397,1456-1462,1554,1724,1757`) | `nep171:house:glass_modern`, `"NEAR Testnet NFT"`, `"NEP-171 Property Deed"`, `"Swap NEAR -> RESPITE"`, NearBlocks | `sol:deed:glass_modern`, `"Solana Collectible Deed"`, `"Swap SOL / USDC -> RESPITE"`, Solscan + tombol *"Share Blink"*. |
| `src/components/ShopStorefrontTabletModal.tsx:200,3166-3167,3970` | Cek `.cerria-social.testnet` / `.buddiesblitz.testnet`, `"How to Swap NEAR -> RESPITE"` | Validator Base58 Solana + *"Pay with SOL / USDC or Swap -> RESPITE"*. |
| `src/components/ShorelineCatchShowcaseModal.tsx:1310-1312` & `HarborFishMarketPanel.tsx:36-44,86,93,144,421,673` | `nearTxHash` → `testnet.nearblocks.io`, `sellerNearAccount`, strip `.testnet`/`.near` | `solanaTxSignature` → `solscan.io/tx/...` (`?cluster=devnet` saat devnet), `sellerWalletAddress`, format singkat Base58 (`7xKp...9mQz`). |
| `src/components/TacticalKioskModal.tsx:358-378,736,874,938` | `hud.nearWalletConnected`, `hud.nearWalletId`, `hud.nearHasGamepassNft`, filter `commander-p1.near/.testnet` | `hud.walletConnected`, `hud.walletAddress`, `hud.hasCitizenPassNft` (dengan alias migrasi bersih). |
| `src/components/CharacterProfileModal.tsx`, `CityFeedModal.tsx`, `SocialChatModal.tsx`, `myThingsRules.ts:55` | `nearAccountId`, `authorNearAccount`, strip `(NEP-245)` | `walletAddress`, `authorWalletAddress`, strip `(Solana Collectible)` / legacy `(NEP-245)` secara aman. |
| `docs/LIVE_OPS_AND_SECURITY_ARCHITECTURE.md` | Dokumentasi kunci NEAR, 1 yoctoNEAR, FCK vs FAK | Perbarui merujuk Solana Ed25519, Privy Embedded Wallet, & arsitektur baru. |

#### Lapisan B — Auth & Privy Solana Wallet
| File / Modul | Status Saat Ini (NEAR) | Arsitektur Baru (Solana + Privy v3) |
|---|---|---|
| `src/lib/privyAuthBridge.tsx` | Hanya OAuth Google; `embeddedWallets.solana.createOnLogin: 'off'`. | Integrasikan subpath `@privy-io/react-auth/solana`: ekspor `useWallets`, `useCreateWallet`, `useSignMessage`, `useSignTransaction`, `useSignAndSendTransaction`, `toSolanaWalletConnectors`. **Pertahankan pola *lazy dynamic `import()`*** (`Promise.all([import('@privy-io/react-auth'), import('@privy-io/react-auth/solana')])`) di dalam `PrivyErrorBoundary` agar *boot* awal 3D tetap cepat dan tahan gagal. Set `appearance.walletChainType: 'solana-only'`, `embeddedWallets.solana.createOnLogin: 'users-without-wallets'`, dan `solana.rpcs` untuk `solana:mainnet` & `solana:devnet` menggunakan `createSolanaRpc` & `createSolanaRpcSubscriptions` dari `@solana/kit`. |
| `src/lib/nearClient.ts` (2.795 baris) | RPC FastNEAR, WebCrypto Ed25519 lokal, Borsh signer, sub-account `.buddiesblitz.testnet`, NEP-413 `/api/near-auth`, `/api/near-relayer`. | **Hapus total** setelah memecah menjadi: (1) `src/lib/apiUrl.ts` (`resolveApiUrl`), (2) `src/lib/solanaConfig.ts` (`SOLANA_CONFIG`, cluster `mainnet-beta` / `devnet`, USDC/WSOL/RESPITE mint, `getSolscanTxUrl`, `getSolscanAccountUrl`, `getSolscanTokenUrl`, `isValidSolanaAddress`), (3) `src/lib/solanaClient.ts` (RPC read balance SOL & SPL ATA, build SOL/SPL transfer instructions via `@solana/kit` + `@solana-program/system` + `@solana-program/token` + `@solana-program/memo`, *sign & verify* via Privy/Wallet Standard, helper Solana Pay & Jupiter). |
| `src/components/NearWalletSelectorModal.tsx` (386 baris) | Modal sub-account `.buddiesblitz.testnet` & Meteor/MyNearWallet. | Ganti dengan `src/components/SolanaWalletModal.tsx`: login 1-klik **Google (Privy Embedded Solana Wallet otomatis tanpa seed phrase)** + tombol **External Solana Wallet** (Phantom, Solflare, Backpack via Privy `toSolanaWalletConnectors`) + mode *Read-Only Address Inspector* (alamat Base58 valid). |
| `src/lib/pendingWalletTxQueue.ts` & `InGameWalletConfirmModal.tsx` | Format metode NEAR (`swap_near_for_respite`, `ft_transfer_call`, `yoctoNEAR`, `< 0.01 NEAR`). | Refaktor menjadi antrean konfirmasi transaksi Solana (`swap_jupiter`, `solana_pay_usdc`, `topup_respite_sol`, `transfer_spl`, `certify_fish_collectible`, `rent_commercial_lot`, `sign_session_auth`) dengan konversi **live USD dari CoinGecko**, estimasi biaya jaringan `< $0.001 (~0.000005 SOL)`, dan lencana pemeriksaan keamanan token (*Token Check*) sebelum tombol `Confirm`. |
| `src/lib/phoneHomeCityNews.ts` & `PersonalWalletPanel.tsx` | `WalletCurrencyId = 'RESPITE' \| 'NEAR' \| 'CERBUCK' \| 'CERCOIN'`, kurs keras `1 NEAR = 400 RESPITE`, `testnet.nearblocks.io`. | `WalletCurrencyId = 'RESPITE' \| 'SOL' \| 'USDC' \| 'CERBUCK' \| 'CERCOIN'` (atau 4 kartu utama `RESPITE`, `SOL`, `CERBUCK`, `CERCOIN` + baris `USDC` terintegrasi pada kartu Solana agar dimensi tumpukan kartu tidak padat). Tab `Swap` mendukung **SOL/USDC ↔ RESPITE** (kurs USD *live* CoinGecko) dan **Solana Token Swap (Jupiter)**. |
| `src/App.tsx` | State HUD `nearWalletConnected`, `nearWalletId`, `nearTestnetBalance`, `hanaWelcomeNearClaimed`, `EMPTY_NEP171_LEDGER`, cek `.buddiesblitz-master.testnet`. | Refaktor ke `walletConnected`, `walletAddress`, `solBalance`, `usdcBalance`, `starterPackClaimed`, `ownedSolanaCollectibles`, serta koneksi langsung ke `useSafePrivy()` + hook Solana. |

#### Lapisan C — Ekonomi In-Game, SPL, Jupiter, Solana Pay & Blinks
| File / Modul | Remnant NEAR | Desain Baru (Solana + CoinGecko) |
|---|---|---|
| `src/lib/catalogPurchaseVerification.ts` | Verifikasi RPC NEAR (`evaluateNearCatalogPurchaseRpcResult`, `ft_transfer_call`). | Ganti dengan `src/lib/solanaTxVerification.ts`: verifikasi `getTransaction` Solana (`jsonParsed`, `maxSupportedTransactionVersion: 0`) untuk memvalidasi *status ok*, *signer*, transfer SOL (`system`) atau SPL (`spl-token` / `transferChecked`), *recipient ATA*, jumlah minimum, dan *memo* `orderId` (anti-replay). |
| `src/components/DexMarketplaceModal.tsx` | `activePair: 'respite_near'`, *candles* sintetis `seededNoise()`, `"One-Way Smart Contract Firewall"`. | Pasangan real Solana + CoinGecko Onchain OHLCV (`SOL/USDC`, `JUP/USDC`, `BONK/USDC`, `WIF/USDC`, `JTO/USDC`, + cari/tempel mint Solana apa pun) + `CITY NFT INDEX / RESPITE`; ganti *firewall* satu arah dengan **Swap Dua Arah Jupiter** (SOL/USDC/SPL) + konversi `SOL/USDC → RESPITE`; tautan bukti ke **Solscan**. |
| `src/components/ChatTransactionWidgets.tsx` & `NpcMerchantAndHouseModal.tsx` | `InlineSwapNearPanel`, `Swap X NEAR`, NearBlocks links. | `InlineSolanaSwapPanel` (*Pay with SOL / USDC / Any Token* via Jupiter + Solana Pay), estimasi USD CoinGecko, tautan Solscan. |
| `src/game/cerriaMerchantPricing.ts`, `atelierDropRules.ts`, `catalogTradability.ts`, `cerriaCityRentalLotsRules.ts`, `cerriaUrbanScooterRules.ts`, `shopStorefrontCatalogEngine.ts`, `cerriaFishingMarket.ts` | Prefix `nep245:*`, `NEP-171`, `cafe-merchant.buddiesblitz.near`, `respitePerNearRate = 400`, `defaultExternalUrl: 'https://near.org'`. | Prefix `sol:*` (dengan fungsi *normalizer* yang tetap membaca riwayat `nep245:*` lama secara aman), label `"Solana Collectible"`, *anchor* nilai `1 RESPITE = $0.05 USD` (atau parameter *live-ops*) yang dihitung dinamis terhadap harga *spot* SOL/USDC dari CoinGecko, serta `defaultExternalUrl: 'https://solana.com'`. |
| `src/game/cerriaRules.ts`, `cerriaTypes.ts`, `CerriaArena.tsx`, `cerriaRemotePresenceSync.ts`, `cerriaSocialGraph.ts`, `friendWorldRing.ts`, `publicChatNameTap.ts` | `NearGamepassSessionState`, `LOBBY_NEAR_TERMINAL_SPEC`, `claimedByNearAccount`, `.testnet`/`.near` suffix checks. | Refaktor ke `SolanaSessionState`, `LOBBY_SOLANA_TERMINAL_SPEC`, `claimedByWallet`, validator Base58, dan utilitas format alamat pendek (`formatShortSolanaAddress`). |

#### Lapisan D — Backend API (`api/`), Supabase, Build/Config/Env & Unit Tests
- **Backend API (`api/`):** Rincian kontrak penuh & anggaran **11 fungsi Vercel (`<= 12` batas Hobby)** ada di [Bagian 6](#6-arsitektur-backend-keamanan--database) (rename `api/remote-assets-proxy.ts` → `api/_remote-assets-proxy.ts`, migrasi `api/_attester.ts`, `api/fish-attest.ts`, `api/shop-rent-quote.ts`, `api/npc-trade.ts`, `api/npc-agent.ts`, `api/city-feed.ts`, `api/wardrobe-purchase.ts`, perluasan `api/coingecko.ts`, serta 2 fungsi baru terkonsolidasi: `api/solana.ts` dan `api/actions/[kind].ts`).
- **Database Supabase:** Rincian migrasi skema, *server write path* untuk profil/rumah Solana-only, & RLS ada di [Bagian 6.4](#64-rencana-migrasi-database-supabase).
- **Build, Config & Env (`package.json`, `vite.config.ts`, `vercel.json`, `.env.example`, `.gitignore`):**
  - **Tambahkan di `package.json`:**
    - `@solana/kit` (`>=3.0.3`), `@solana-program/system` (`>=0.8.0`), `@solana-program/token` (`>=0.6.0`), `@solana-program/memo` (`>=0.8.0`) — *peer dependencies* resmi `@privy-io/react-auth/solana` v3.
    - `@solana/pay` (untuk `encodeURL` QR / *deep-link* Solana Pay; atau *lightweight builder* standar Solana Pay URL jika ingin menghindari beban `@solana/web3.js` v1 — lihat catatan di Bagian 4.3).
    - `@solana/actions` (atau tipe & header standar `ACTIONS_CORS_HEADERS` untuk Blinks tanpa menambah *bundle* klien).
    - `bs58` (atau manfaatkan `@scure/base` yang sudah menjadi *transitive dep* Privy — merekomendasikan `bs58` eksplisit di `package.json` agar stabil & terketik jelas).
  - **Perbarui `vite.config.ts`:**
    - Perbarui impor `L10` ke `./api/_remote-assets-proxy.ts`.
    - Hapus 4 stub Solana dari `privyUnusedOptionalPeerStubPlugin` (`L29-76`), dan tambahkan stub `'@privy-io/react-auth/solana'` di dalam `if (options.stubInactivePrivyInDev)` (`L78-88`).
    - Salin seluruh variabel lingkungan server (`COINGECKO_*`, `JUPITER_API_KEY`, `SOLANA_*`, `KAI_SOLANA_PRIVATE_KEY`, `WARDROBE_SIGNING_SECRET`, `SESSION_SIGNING_SECRET`, `SUPER_ADMIN_*`, `LIVE_OPS_ADMIN_EMAILS`, `SUPABASE_*`, `GEMINI_API_KEY`) dari `loadEnv` ke `process.env` (`L229-232`).
    - Ganti nama `nearSubAccountRelayerDevPlugin` → `cerriaLocalApiDevPlugin` (`L109-226`) dan **tambahkan mount dev middleware** untuk `/api/coingecko`, `/api/live-ops`, `/api/solana`, serta `/api/actions/*`.
    - Hapus `'@hot-labs/near-connect'` dari `optimizeDeps.include` (`L288`) dan `/@hot-labs/`, `/borsh/` dari `manualChunks` (`L303,307`); karena `optimizeDeps.noDiscovery: true` (`L267`), **tambahkan secara eksplisit** `'@solana/kit'`, `'@solana-program/system'`, `'@solana-program/token'`, `'@solana-program/memo'`, `'bs58'`, serta `...(hasValidPrivyAppId ? ['@privy-io/react-auth', '@privy-io/react-auth/solana'] : [])` ke `optimizeDeps.include`, dan tambahkan `/@solana/` & `/@solana-program/` ke chunk `'vendor-web3'`.
  - **Perbarui `vercel.json`:**
    - Tambahkan header `ACTIONS_CORS_HEADERS` (`Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET,POST,PUT,OPTIONS`, `Access-Control-Allow-Headers: Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids`, `X-Action-Version: 2.1.3`, `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`) untuk `/actions.json` dan `/api/actions/(.*)`.
    - Pastikan `rewrites` mengecualikan `/actions.json` selain `/api/` (`"source": "/((?!api/|actions\\.json).*)"`).
  - **Perbarui `.env.example`:** Hapus seluruh 15+ variabel NEAR (`NEAR_MASTER_*`, `VITE_NEAR_*`, `MARKET_CONTRACT_ID`, `HANA_CLAIM_ATTESTER_PRIVATE_KEY`, `VITE_ENABLE_ATTESTED_HANA_CLAIM`) dan ganti dengan variabel Solana + CoinGecko + Jupiter (dirinci di Bagian 6.5).
  - **Perbarui `.gitignore`:** Hapus `contracts/**/target/near/` jika tidak dipakai, tambahkan `.env.local` & kunci signer lokal (`*.keypair.json`).
- **Unit Tests (`src/**/*.test.ts`):**
  - **8 file test yang perlu refaktor mendalam:** `catalogPurchaseVerification.test.ts` (→ `solanaTxVerification.test.ts`), `pendingWalletTxQueue.test.ts`, `phoneHomeCityNews.test.ts`, `cerriaBrand.test.ts`, `cerriaRules.test.ts`, `cerriaUrbanScooter.test.ts`, `catalogTradability.test.ts`, `myThingsRules.test.ts`.
  - **13 file test *fixture* yang perlu pembaruan alamat `.testnet` → alamat Base58 Solana:** `socialAndProfileRules.test.ts`, `cerriaCitizenRoles.test.ts`, `cerriaDailyMissions.test.ts`, `cerriaPrivacySettings.test.ts`, `cerriaRemotePresenceSync.test.ts`, `cerriaSocialGraph.test.ts`, `friendWorldRing.test.ts`, `publicChatNameTap.test.ts`, `shopRentalClient.test.ts`, `shopRentalEngine.test.ts`, `shopRentalSimulation.test.ts`, `lettersRules.test.ts`, `walletPinLock.test.ts`.
  - **Test baru yang wajib ditambah:** `src/lib/coingecko.test.ts`, `src/lib/tokenSafetyScore.test.ts`, `src/lib/solanaClient.test.ts`, `src/lib/solanaAuth.test.ts`.

---

## 4. Arsitektur Integrasi CoinGecko API & Developer Resources

### 4.1 Peta Endpoint CoinGecko API v3 & Onchain (GeckoTerminal) Terverifikasi

Seluruh panggilan CoinGecko **harus melalui proxy server `/api/coingecko`** agar API key tidak pernah terekspos ke browser, caching terpusat, dan *error* `429` ditangani secara seragam.

| Aksi Proxy (`/api/coingecko?action=...`) | Endpoint Upstream CoinGecko Terverifikasi | Tier | TTL Cache (`s-maxage` / `swr`) | Konsumen di Cerria |
|---|---|---|---|---|
| `markets` | `GET /coins/markets?vs_currency=usd&ids=...&sparkline=true&price_change_percentage=24h` | Demo + Pro | `30s` / `60s` | CERRIA OS Home Widget 3 (*Solana Pulse*), *SOL header pill* di DEX, konversi USD Wallet & Confirm Modal |
| `simple_price` | `GET /simple/price?ids=solana,usd-coin&vs_currencies=usd&include_24hr_change=true` | Demo + Pro | `20s` / `45s` | Perhitungan harga USD *real-time* di checkout, `api/shop-rent-quote.ts`, dan `api/npc-agent.ts` |
| `token_prices` | `GET /onchain/simple/networks/solana/token_price/{addresses}` (hingga 100 mint) | Demo + Pro | `20s` / `45s` | Valuasi USD portofolio SPL di Wallet & fitur *Pay with Any Token* |
| `token` | `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | Demo + Pro | `30s` / `60s` | *Pre-Swap Token Check* (harga, FDV, volume 24j, likuiditas reserve, pool utama) |
| `token_info` | `GET /onchain/networks/solana/tokens/{address}/info` | Demo + Pro | `120s` / `300s` | *Pre-Swap Token Check* keamanan: `gt_score`, `gt_score_details`, `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_holding_percentage`, `holders.distribution_percentage` (`top_10`, `11_20`, `21_40`, `rest`) |
| `token_check` *(agregator server)* | Menggabungkan `tokens/{address}?include=top_pools` + `tokens/{address}/info` (+ opsional `top_holders` jika tier Analyst/Pro) dalam **1 HTTP call klien** | Demo + Pro *(degradasi halus)* | `30s` / `60s` | Aplikasi **Token Check** di CERRIA OS & *pre-swap safety check* di `InGameWalletConfirmModal` |
| `ohlcv` | **Default (Demo + Pro):** `GET /onchain/networks/solana/pools/{pool_address}/ohlcv/{timeframe}` (`minute`/`hour`/`day`, `aggregate=5\|15\|1`). Jika klien hanya mengirim token `address` pada tier Demo, server menyelesaikan `top_pools[0]` dari `tokens/{address}?include=top_pools` yang di-cache. **Analyst/Pro opsional:** `GET /onchain/networks/solana/tokens/{address}/ohlcv/{timeframe}` hanya dipanggil langsung saat `COINGECKO_API_TIER === 'pro'`. | Demo + Pro *(pool)* / **Analyst+ *(token)*** | `30s` / `60s` | Grafik *Candlestick + Volume* asli di `DexMarketplaceModal.tsx` (menggantikan `seededNoise()`) |
| `pool_trades` | `GET /onchain/networks/solana/pools/{pool_address}/trades` | Demo + Pro | `15s` / `30s` | Tab *Trades* & kalkulasi *Buy/Sell Pressure bar* di `DexMarketplaceModal.tsx` |
| `trending` | `GET /onchain/networks/solana/trending_pools?include=base_token` | Demo + Pro | `60s` / `120s` | Chip token *long-tail* populer di *Token Check*, *City Feed Market Note*, & konteks `api/npc-agent.ts` |
| `new_pools` | `GET /onchain/networks/solana/new_pools?include=base_token` | Demo + Pro | `60s` / `120s` | Tab eksplorasi token baru (48 jam terakhir) di *Token Check* |
| `search` | `GET /onchain/search/pools?query={q}&network=solana` | Demo + Pro | `45s` / `90s` | Pencarian token/pool Solana berdasarkan simbol, nama, atau alamat mint di `DexMarketplaceModal` & `Token Check` |
| `top_holders` *(Analyst+)* | `GET /onchain/networks/solana/tokens/{address}/top_holders` | **Analyst / Pro only** | `180s` / `300s` | Detail tambahan konsentrasi top holder di `token_check` (**dilewati otomatis** jika `COINGECKO_API_TIER !== 'pro'` agar tidak membuang kuota dengan error 403/401) |

### 4.2 Desain Proxy Serverless `/api/coingecko` & Penanganan Kuota
Arsitektur `api/coingecko.ts` diperluas dengan prinsip keamanan dan keandalan berikut:
1. **Pemisahan Ketat Demo vs Paid (Mencegah Error `10010`/`10011`):**
   - Jika `COINGECKO_API_TIER === 'pro'` (termasuk paket **Analyst** dari *Long Tail Builder Kit*, Lite, atau Pro) DAN `COINGECKO_API_KEY` terisi:
     - Base URL: `https://pro-api.coingecko.com/api/v3`
     - Header: `x-cg-pro-api-key: <KEY>`
   - Jika `COINGECKO_API_TIER === 'demo'` (default) DAN `COINGECKO_API_KEY` terisi:
     - Base URL: `https://api.coingecko.com/api/v3`
     - Header: `x-cg-demo-api-key: <KEY>`
   - Jika `COINGECKO_API_KEY` kosong (mode *local dev* tanpa kunci):
     - Base URL: `https://api.coingecko.com/api/v3` tanpa header API key (khusus *onchain* dapat *fallback* baca-saja ke `https://api.geckoterminal.com/api/v2` tanpa header kunci).
2. **Routing Tier-Aware & Validasi Input Ketat (Anti-SSRF & Anti-Waste Quota):**
   - Setiap 4xx/5xx upstream tetap memotong kuota CoinGecko. Oleh karena itu `/api/coingecko` **wajib memvalidasi** `address` & `pool` terhadap regex Base58 (`^[1-9A-HJ-NP-Za-km-z]{32,44}$`), `timeframe` dalam whitelist (`minute`, `hour`, `day`), `aggregate` dalam whitelist (`1`, `5`, `15`, `4`), dan panjang `query` (1–64 karakter) **sebelum** memanggil upstream.
   - Untuk `action=ohlcv`, jangan pernah memanggil `/tokens/{address}/ohlcv/{timeframe}` pada tier Demo (endpoint tersebut khusus Analyst/Pro dan akan gagal + membakar kuota); selalu gunakan `/pools/{pool_address}/ohlcv/{timeframe}` secara default pada tier Demo (dengan resolusi `top_pools[0]` ter-cache bila klien mengirim mint token), dan gunakan jalur token-OHLCV langsung hanya jika `COINGECKO_API_TIER === 'pro'`. Hal yang sama berlaku untuk `top_holders` (hanya dipanggil saat `COINGECKO_API_TIER === 'pro'`).
3. **Multi-Layer Caching & Anti-429 Backoff:**
   - **Layer 1 (Browser):** `src/lib/coingecko.ts` menyimpan `Map<cacheKey, { ts, ttlMs, promise | data }>` termasuk *in-flight request deduplication* (2 komponen memanggil `markets` bersamaan hanya mengirim 1 request).
   - **Layer 2 (Vercel Edge CDN):** Header `Cache-Control: public, s-maxage=<ttl>, stale-while-revalidate=<swr>` pada setiap respons `200 OK`.
   - **Layer 3 (Server Instance Warm Cache + Circuit Backoff):** `Map` LRU ringan (maks 200 entri) di `api/coingecko.ts` menyimpan *stale snapshot* hingga 10 menit; jika upstream mengembalikan `429`, lakukan *retry* 1x dengan *exponential backoff* (`400ms` + *jitter*), lalu sajikan *stale snapshot* bertanda `stale: true` daripada menjatuhkan UI.
4. **Mount di Vite Dev Middleware + Injeksi Env:** Ekspor `handleCoinGeckoRequest` dari `api/coingecko.ts`, daftarkan di `vite.config.ts` (`cerriaLocalApiDevPlugin`), dan salin `COINGECKO_API_KEY` + `COINGECKO_API_TIER` dari `loadEnv` ke `process.env` agar `npm run dev` lokal memakai API key & tier yang identik dengan produksi Vercel.

### 4.3 Long Tail Builder Kit, CoinGecko MCP & Ekosistem Solana Dev
- **CoinGecko Builder Kit:** Pendaftar hackathon mendapat akses **CoinGecko Analyst API** (`500 calls/min`, `500,000 credits/mo`, 60+ endpoint, termasuk `top_holders`, `holders_chart`, `trades`). Set `COINGECKO_API_TIER="pro"` + kunci Analyst di Vercel Environment Variables agar otomatis mengaktifkan jalur `pro-api.coingecko.com` dan memperkaya fitur `token_check`.
- **CoinGecko MCP & Agent Tooling (Pengembangan & Opsional Track AI Agents):**
  - Free Remote MCP: `https://mcp.api.coingecko.com/mcp`
  - Pro/Analyst Remote MCP: `https://mcp.pro-api.coingecko.com/mcp`
  - Docs MCP: `https://docs.coingecko.com/mcp` & indeks LLM `https://docs.coingecko.com/llms.txt`
  - CoinGecko Agent Skill: digunakan tim pengembang saat membangun integrasi dan menjadi fondasi apabila tim membangun proyek AI Agent terpisah untuk track kedua.
- **Catatan Paket Solana (`@solana/kit` vs `@solana/pay`):**
  - `@privy-io/react-auth/solana` v3 menggunakan **Solana Kit (`@solana/kit` v3+)** dan `@solana-program/system|token|memo`.
  - `@solana/pay` memakai format URL standar spesifikasi Solana Pay (`solana:<recipient>?amount=<num>&spl-token=<mint>&reference=<pubkey>&label=<str>&message=<str>&memo=<str>`). Untuk menjaga ukuran *bundle* klien tetap ramping (tanpa menarik dua versi RPC web3 sekaligus), modul `src/lib/solanaPay.ts` dapat membangun & mem-parsing URL Solana Pay sesuai spesifikasi resmi (kompatibel 100% dengan Phantom/Solflare QR scanner) sambil tetap mengekspor/menggunakan `@solana/pay` jika diperlukan di utilitas verifikasi.

### 4.4 Kepatuhan Atribusi CoinGecko & GeckoTerminal
- Unduh aset logo resmi ke lokal:
  - `public/assets/branding/coingecko-logo.svg` (atau `.png` resmi dari *CoinGecko Brand Assets*)
  - `public/assets/branding/geckoterminal-logo.svg`
- Buat komponen reusable `src/components/CoinGeckoAttributionBadge.tsx` dengan 2 varian:
  - `variant="market"`: Logo lokal CoinGecko + teks `"Data provided by CoinGecko"` → `<a href="https://www.coingecko.com/en/api?utm_source=cerria&utm_medium=referral" target="_blank" rel="noopener noreferrer">`.
  - `variant="onchain"`: Logo lokal GeckoTerminal/CoinGecko + teks `"On-chain data by GeckoTerminal · CoinGecko API"` → `<a href="https://www.geckoterminal.com?utm_source=cerria&utm_medium=referral" target="_blank" rel="noopener noreferrer">`.
- Pasang komponen ini secara persisten di: (1) Widget *Solana Market Pulse* (`SmartphoneOsModal.tsx`), (2) Aplikasi *Token Check*, (3) Footer grafik & header `DexMarketplaceModal.tsx`, dan (4) Catatan kurs di `InGameWalletConfirmModal.tsx` & `PersonalWalletPanel.tsx`.

---

## 5. Arsitektur Frontend UI/UX (Memanfaatkan Fitur Existing Game)

```mermaid
flowchart LR
    User["Pemain Cerria (Web 3D)"] --> Hero["Hero & Login (Google Privy Embedded Solana / Phantom / Guest)"]
    Hero --> Phone["CERRIA OS Smartphone"]
    Hero --> Plaza["Plaza Kiosk -> DEX & Marketplace"]
    Hero --> Shops["Storefronts / Lot Rent / Harbor Fish Market"]

    Phone --> Pulse["Widget: Solana Market Pulse (7d Sparkline + Mood)"]
    Phone --> Check["App: Pre-Swap Token Check (Safety Card)"]
    Phone --> Wallet["App: Personal Wallet (SOL/USDC/RESPITE + Swap + Confirm)"]

    Pulse --> CGProxy["/api/coingecko (Edge + Warm Cache)"]
    Check --> CGProxy
    Plaza --> CGProxy
    Wallet --> CGProxy

    CGProxy --> CGAPI["CoinGecko API v3 + Onchain (GeckoTerminal)"]

    Wallet --> SolApi["/api/solana (Auth + Verify + Jupiter + Profile Sync)"]
    Plaza --> SolApi
    Shops --> SolPay["Solana Pay + Pay with Any Token -> USDC"]
    Shops --> Blinks["Solana Actions / Blinks (/api/actions/[kind])"]

    SolApi --> JupAPI["Jupiter Unified API (api.jup.ag)"]
    SolApi --> SolRPC["Solana RPC (Mainnet / Devnet)"]
    SolPay --> SolRPC
    Blinks --> SolRPC
    Wallet --> SolRPC
```

### 5.1 Hero & Onboarding Rebrand (`src/App.tsx`, `src/lib/privyAuthBridge.tsx`, `src/components/SolanaWalletModal.tsx`)
- **Hero Emblem (`src/App.tsx:12711-12765`):** Ganti pelat logo NEAR dengan **mark & wordmark Solana** lokal + *caption* halus *"Powered by CoinGecko"*. Pertahankan tombol tunggal `PLAY NOW` dan `CERRIA_OFFICIAL_TICKER`.
- **Alur Login Bebas Friksi (`onboardingStep === 'auth_choice'`):**
  1. **CTA Utama:** `CONTINUE WITH GOOGLE` → Privy OAuth Google otomatis membuat **Embedded Solana Wallet** (`createOnLogin: 'users-without-wallets'`) tanpa *seed phrase*, tanpa ekstensi browser.
  2. **CTA Sekunder:** `Connect Solana Wallet` → membuka `SolanaWalletModal.tsx` (Phantom, Solflare, Backpack via Privy `toSolanaWalletConnectors`).
  3. **CTA Tersier:** `Play as Guest` → tur kota gratis; ketika pemain membuka fitur berbayar/wallet, prompt mengarahkan ke Google atau Solana Wallet (bebas referensi NEAR).

### 5.2 CERRIA OS Smartphone (`src/components/SmartphoneOsModal.tsx`, `src/lib/phoneHomeCityNews.ts`)
Tanpa menambah menu rumit, seluruh kapabilitas konsumen ditempatkan pada 2 titik alami di CERRIA OS:
1. **Home Bento Widget 3 — *Solana Market Pulse* (`#L555-L602`):**
   - Menampilkan 3 token utama (`SOL`, `JUP`, `BONK`) dengan harga USD *live*, perubahan 24 jam, **mini 7d SVG sparkline** (data `sparkline_in_7d` sudah tersedia di `CoinGeckoMarketToken`), dan **lencana Market Mood bahasa sehari-hari** (`"Calm"`, `"Moving Up"`, `"Busy Day"`, `"Cooling Down"`) yang dihitung dari rata-rata pergerakan 24 jam.
   - **Catatan HTML/Aksesibilitas (`SmartphoneOsModal.tsx:556-602`):** Saat ini wadah luar Widget 3 berupa elemen `<button>`. Refaktor wadah luar tersebut menjadi kontainer interaktif non-button (`<div role="button" tabIndex={0}>` dengan handler `onClick`/`onKeyDown` + `e.stopPropagation()` pada tautan footer) agar `CoinGeckoAttributionBadge variant="market"` (`<a>`) **tidak pernah bersarang di dalam `<button>`**.
   - Ketukan pada widget langsung membuka aplikasi **`Token Check`** (bukan hanya menu Wallet mentah).
2. **Aplikasi Baru 1-Layar: `Token Check` (`SmartphoneAppId` + `'token_check'`):**
   - Mengisi **slot #10** yang memang masih kosong di baris ke-3 `gridApps` (grid 4 kolom, saat ini 9 ikon — tetap rapi, nol kekacauan).
   - **UX "Before You Buy" dalam 3 Detik (mengikuti contoh resmi track hackathon):**
     - *Input tunggal:* Kotak tempel alamat mint Solana **ATAU** 1-ketuk *chip* token *long-tail* yang sedang tren (dari `/api/coingecko?action=trending`) / *chip* ekosistem (`SOL`, `JUP`, `BONK`, `WIF`, `JTO`).
     - *Komputasi di balik layar (`src/lib/tokenSafetyScore.ts`):* Memanggil `/api/coingecko?action=token_check&address=<mint>` dan menerjemahkan metrik mentah (`gt_score`, `reserveUsd`, `volume24hUsd`, `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_holding_percentage`, `distribution_percentage.top_10`, usia pool) menjadi **Safety Verdict bahasa manusia**:
       - **Status Ringkas:** `"Looks Healthy"` (hijau) / `"Check Carefully"` (kuning) / `"High Risk"` (merah).
       - **3–4 Pill Mudah Dibaca:**
         - *Liquidity:* `"Easy to trade ($X.XM)"` / `"Thin market ($XXK)"` / `"Very low liquidity"`.
         - *Token Safety:* `"Supply locked"` (jika `mint_authority == null && freeze_authority == null`) atau `"Mint/Freeze still active"` / `"Honeypot warning"`.
         - *Holders & Activity:* `"Broadly held"` vs `"Top 10 hold XX%"` + `"Active 24h"` / `"Quiet"`.
         - *Price & 24h Move* + `CoinGeckoAttributionBadge variant="onchain"`.
       - **1 CTA Utama:** `"Open in DEX"` (membuka `DexMarketplaceModal` langsung pada token/pool tersebut untuk melihat grafik OHLCV atau melakukan swap Jupiter).

### 5.3 DEX & Marketplace Overhaul (`src/components/DexMarketplaceModal.tsx`, `src/components/CityTransitKioskModal.tsx`)
- **Pertahankan struktur 3-tab eksisting** (`Chart | Marketplace | Portfolio`) agar UI tetap ringan dan familiar; ubah label Card 3 di `CityTransitKioskModal.tsx:565` menjadi **`SOLANA / RESPITE`**.
- **Pemilih Pasangan Real + Long-Tail Search:**
  - *Preset pairs:* `SOL/USDC`, `JUP/USDC`, `BONK/USDC`, `WIF/USDC`, `JTO/USDC`, dan **`CITY NFT INDEX / RESPITE`** (tetap ada untuk ekonomi kota, diperkaya ekuivalen USD dari CoinGecko).
  - *Search / Paste Mint:* Menggunakan `/api/coingecko?action=search&query=...` sehingga pemain bisa membuka grafik token Solana *long-tail* apa pun.
- **Grafik Candlestick & Metrik Asli:**
  - Hapus generator sintetis `seededNoise()` (`#L457-L550`) untuk pasangan Solana dan sambungkan ke `/api/coingecko?action=ohlcv` (mapping timeframe UI `5m → minute/5`, `15m → minute/15`, `1H → hour/1`, `1D → day/1`).
  - Sambungkan strip `5m / 1h / 24h`, *Buy Pressure bar* (`#L2183`), dan tabel *Recent Trades* ke data asli `/api/coingecko?action=pool_trades` + atribut pool.
- **Panel Eksekusi Swap Asli (Menggantikan *"One-Way Smart Contract Firewall"* `#L2448`):**
  - Mode **Solana Token Swap:** Quote & eksekusi dua arah (`Buy` & `Sell`) melalui `/api/solana` (`action=jupiter_quote|jupiter_swap|jupiter_execute`, terhubung ke Jupiter Swap v1 / Ultra API) dan ditandatangani lewat Privy `useSignAndSendTransaction` / `useSignTransaction`.
  - Mode **City Top-Up (`SOL / USDC → RESPITE`):** Menggunakan kurs USD *live* CoinGecko untuk mengonversi SOL atau USDC ke `RESPITE` dengan bukti transaksi tertaut ke **Solscan**.
  - Footer grafik menampilkan `CoinGeckoAttributionBadge variant="onchain"`.

### 5.4 Wallet & In-Game Checkout — "Pay with Any Token" (`PersonalWalletPanel.tsx`, `WalletCurrencyCardStack.tsx`, `InGameWalletConfirmModal.tsx`)
- **Card Stack (`WalletCurrencyCardStack.tsx`):**
  - Ganti kartu `NEAR` dengan kartu **`SOL`** (emblem Solana, menampilkan saldo `SOL` + ekuivalen USD CoinGecko + sub-saldo `USDC` yang dimiliki). Kartu `RESPITE`, `CERBUCK`, dan `CERCOIN` tetap utuh.
- **Swap Tab (`PersonalWalletPanel.tsx`):**
  - Mode 1: `SOL / USDC ↔ RESPITE` (kurs adil berbasis harga USD CoinGecko *live*, bukan kurs statis `1 NEAR = 400`).
  - Mode 2: `CERBUCK ↔ CERCOIN` (ekonomi sosial *off-chain* tetap dipertahankan).
- **Alur "Pay with Any Token" di Checkout Toko / Sewa Lot / Properti / Starter Pass:**
  1. Item di toko/katalog memiliki harga jelas dalam `RESPITE` **plus ekuivalen USD transparan** (mis. `50 RESPITE · ≈ $2.50 USD`).
  2. Pembeli memilih metode bayar: **`RESPITE`**, **`USDC`**, **`SOL`**, atau **`Pay with Any Solana Token`** (mis. `BONK`, `JUP`, `WIF`).
  3. Di balik layar:
     - Aplikasi memanggil `/api/coingecko?action=token_check` untuk mengecek likuiditas & kurs USD token pembayar.
     - Memanggil `/api/solana` (`action=jupiter_quote` + `jupiter_swap` dengan mode `ExactOut` atau quote tepat jumlah USDC tujuan) untuk menyusun swap *under-the-hood* dari token pembayar → **USDC** menuju dompet treasury/merchant Cerria.
     - Opsional: menghasilkan **Solana Pay QR / Link** (`solana:<treasury>?amount=...&spl-token=<usdc_mint>&memo=...`) jika pembeli ingin membayar dari dompet ponsel eksternal.
  4. `InGameWalletConfirmModal.tsx` menampilkan ringkasan bahasa manusia: *"Pay 125,000 BONK (≈ $2.50 USD · Live rate by CoinGecko) → Merchant receives 2.50 USDC · Solana network fee: < $0.001"* sebelum pemain menekan **`Confirm`**.

### 5.5 Ekonomi Kota, Storefronts, Harbor Fish Market, Blinks, Misi & Guardrail NPC
- **Storefronts, Atelier Drops, Lot Rent & Properti (`ShopStorefrontTabletModal.tsx`, `LotRentalModal.tsx`, `RealEstateCatalogModal.tsx`):**
  - Menampilkan estimasi USD CoinGecko + opsi pembayaran `SOL / USDC / Any Token`.
  - **Lot Rent (`api/shop-rent-quote.ts`):** Mempertahankan siklus *lock-in* `SignedRentPriceQuote` Ed25519, namun menghitung jumlah `SOL`/`USDC`/`RESPITE` di sisi server dari harga *spot* CoinGecko *live* (harga terkunci selama masa sewa 30 hari).
  - **Solana Blinks 1-Tap Share:** Tombol *"Share Blink"* pada item Atelier Drop, listing Properti, atau listing Ikan Trofi menghasilkan tautan `https://dial.to/?action=solana-action:https://<domain>/api/actions/...` sehingga teman di X/Telegram/browser bisa melihat detail & membeli/memberi tip langsung lewat Solana Actions.
- **Harbor Fish Market (`HarborFishMarketPanel.tsx`):**
  - Pertahankan layout 2-tab ramah konsumen (`My Bucket` + `Harbor Board`), ganti `nearTxHash`/`sellerNearAccount` → Solscan & alamat pendek Solana, tambahkan estimasi `≈ $X.XX` (CoinGecko) + banner menyenangkan `"Busy Harbor Day"` saat volume/momentum pasar Solana 24j meningkat.
- **Daily Missions & City Feed (`cerriaDailyMissions.ts`, `CityFeedModal.tsx`):**
  - Tambahkan 1 misi harian berulang: `check_market_pulse` (*"Check Today's Solana Pulse"* → `+20 CerBucks / +25 XP`).
  - Tambahkan 1 kartu tersemat opsional di `CityFeedModal`: *"Cerria Market Note"* (1 kalimat bahasa sehari-hari tentang pergerakan token Solana hari ini dari CoinGecko, tertaut ke `Token Check`).
- **Guardrail NPC (`api/npc-chat.ts` vs `api/npc-agent.ts`):**
  - Obrolan kasual (`api/npc-chat.ts`) tetap **100% bebas jargon kripto** sesuai persona yang terkunci.
  - AI Concierge (`api/npc-agent.ts`) mendapatkan konteks *live* CoinGecko (harga SOL/USDC, *Market Mood*, *top mover*) dan dapat memancarkan `[[ACTION:open_token_check|<mint>]]` atau `[[ACTION:swap_sol_respite|<amount>]]` sambil menjawab dalam bahasa sehari-hari yang sederhana.

---

## 6. Arsitektur Backend, Keamanan & Database

### 6.1 Kontrak Lengkap API Routes (`api/*`) & Anggaran Vercel Hobby (≤ 12 Fungsi)
Semua berkas di `api/` tetap **self-contained** (hanya impor `node:*` atau `./_*`, nol impor browser/Three.js dari `../src/` kecuali modul data murni seperti di `wardrobe-purchase.ts`) agar aman di runtime Vercel Node 22.

> **Anggaran Vercel Serverless Functions (Batas Paket Hobby = 12 Fungsi):**  
> - **Eksisting (sebelum migrasi):** 10 berkas routable (`city-feed`, `coingecko`, `fish-attest`, `live-ops`, `npc-agent`, `npc-chat`, `npc-trade`, `remote-assets-proxy`, `shop-rent-quote`, `wardrobe-purchase`).  
> - **Pembersihan:** Rename `api/remote-assets-proxy.ts` → `api/_remote-assets-proxy.ts` (berkas berawalan `_` tidak di-deploy sebagai fungsi Vercel; sebelumnya memang selalu mengembalikan 404 di Vercel dan hanya dipakai middleware dev/preview Vite) → turun menjadi **9 fungsi**.  
> - **Penambahan Terkonsolidasi:** Hanya **2 fungsi baru** (`api/solana.ts` + `api/actions/[kind].ts`) → **Total = 11 fungsi serverless (`<= 12`, lolos batas Vercel Hobby)**.

| Route / File | Method | Status | Fungsi & Kontrak Utama |
|---|---|---|---|
| `/api/coingecko` (`api/coingecko.ts`) | `GET` | **Perluas** | Proxy terpadu CoinGecko v3 & Onchain Solana (`action=markets\|simple_price\|token_prices\|token\|token_info\|token_check\|ohlcv\|pool_trades\|trending\|new_pools\|search\|top_holders`). Strict Demo vs Pro header, validasi Base58, pool-level OHLCV default pada Demo, *edge + warm cache*, backoff 429. |
| `/api/solana` (`api/solana.ts`) | `GET`, `POST` | **Baru (Router Terkonsolidasi)** | Satu fungsi serverless untuk seluruh operasi Solana & persistensi terverifikasi: <br>• `GET ?action=auth_nonce&wallet=<Base58>`: menerbitkan *challenge nonce* (TTL 5 menit, tersimpan di `cerria_auth_nonces`).<br>• `POST { action: 'auth_verify', walletAddress, message, signatureBase58 }`: verifikasi tanda tangan **Solana Ed25519** (menggantikan NEP-413 `/api/near-auth`) via `node:crypto`, menerbitkan *signed session token* HMAC-SHA256 (`SESSION_SIGNING_SECRET`).<br>• `POST { action: 'verify_tx', txSignature, orderId, expectedUsd? }`: menggantikan `/api/near-relayer` (`verify_catalog_purchase`), memverifikasi `getTransaction` Solana (`finalized`/`confirmed`, *status ok*, *signer*, transfer SOL/SPL USDC ke `SOLANA_TREASURY_WALLET`, jumlah minimum, *memo* `orderId` anti-replay), lalu mengkredit `RESPITE` / *entitlement* secara atomik.<br>• `GET ?action=jupiter_quote&...` & `POST { action: 'jupiter_swap' \| 'jupiter_execute', ... }`: proxy **Jupiter Unified API** (`https://api.jup.ag`, header `x-api-key: JUPITER_API_KEY` atau *fallback keyless* 0.5 RPS, batas slippage `<= 300 bps`).<br>• `POST { action: 'profile_sync' \| 'house_interior_sync', ... }`: jalur tulis *server-authorized* untuk menyimpan `cerria_profiles` dan `cerria_house_interiors` bagi pengguna Privy Google / External Solana Wallet (tanpa Supabase Auth JWT) — memverifikasi *Solana session token* lalu menulis dengan `SUPABASE_SERVICE_ROLE_KEY`. |
| `/api/actions/[kind]` (`api/actions/[kind].ts`) | `GET`, `POST`, `OPTIONS` | **Baru (1 Fungsi)** | **Solana Actions & Blinks** (`kind = 'pay' \| 'listing'`; `public/actions.json` memetakan `/blink/*` → `/api/actions/*`). `GET` mengembalikan metadata `ActionGetResponse` (ikon item/toko Cerria, harga USD CoinGecko *live*, tombol cepat). `POST` menerima `{ account }`, menyusun `VersionedTransaction` transfer USDC/SOL (atau *memo* pembelian), dan mengembalikan `{ transaction: base64, message }`. |
| `api/_attester.ts` & `api/_remote-assets-proxy.ts` | *(internal, bukan route)* | **Refaktor / Rename** | `_attester.ts`: migrasi dari NEAR `ed25519:<base58>` & `ACCOUNT_ID_RE` → **Solana Base58 keypair/pubkey** (`SOLANA_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/`), tambah `verifySolanaEd25519Signature(pubkeyBase58, messageBytes, sigBytes)` memakai native Node 22 `crypto.verify(null, ...)`, perbarui CORS origins. `_remote-assets-proxy.ts`: dipindah ke prefix `_` agar hanya berjalan di Vite dev/preview. |
| `/api/fish-attest` (`api/fish-attest.ts`) | `POST` | **Refaktor** | Validasi `playerWallet` (Base58) + *species plausibility bounds* (`SPECIES_MAX_WEIGHT_KG`), ganti `TOKEN_ID_RE` ke `^sol-fish-[a-z0-9_]+-\d{4}$`, tandatangani pesan kanonis `cerria-fish-mint-v2\|...` dengan Ed25519. |
| `/api/shop-rent-quote` (`api/shop-rent-quote.ts`) | `GET`, `POST` | **Refaktor** | Hapus `.toLowerCase()` pada `SUPER_ADMIN_WALLET` & `actorWallet` (`L67,69`, wajib *case-sensitive* Base58!), hitung `amountUsdc` & `amountSol` secara *server-side* dari CoinGecko `simple_price`, tandatangani `cerria-lot-rent-v2\|<lot_id>\|<wallet>\|<amount_respite>\|<amount_usdc_micro>\|<term_days>\|<expires_at_ms>`. |
| `/api/npc-trade` (`api/npc-trade.ts`) | `POST` | **Refaktor** | Migrasikan Kai Autonomous Treasury Agent (`create_session` + `execute`) dari NEAR Borsh/RPC ke **Solana RPC + SPL/USDC/RESPITE settlement** memakai `KAI_SOLANA_PRIVATE_KEY`, mempertahankan seluruh *treasury risk guardrails* (`CAPS`: `perTx`, `daily`, `reserveFloor`, `breakerDropPct`, `profitLockPct`, `stockPerSpeciesRarity`). |
| `/api/npc-agent` (`api/npc-agent.ts`) | `POST` | **Refaktor** | Ganti `playerNearAccount`/`nearBalance`/`swap_near_respite` → `playerWallet`/`solBalance`/`usdcBalance`/`swap_sol_respite`/`open_token_check`; injeksikan ringkasan pasar Solana CoinGecko *live* (di-cache 60d di server) ke *system instruction* agar AI Concierge menjawab pertanyaan pasar dengan angka asli (nol halusinasi). |
| `/api/city-feed` (`api/city-feed.ts`) | `GET`, `POST` | **Refaktor** | Hapus `.toLowerCase()` di **`L324`** dan perbarui regex di **`L326`** agar menerima alamat Base58 *case-sensitive* (`SOLANA_PUBKEY_RE`); baca/tulis tabel `public.cerria_city_feed_posts` pada kolom `author_wallet_address`. |
| `/api/wardrobe-purchase` (`api/wardrobe-purchase.ts`) | `POST` | **Refaktor** | Dukung otorisasi lewat **Solana Signed Session** (`/api/solana` `auth_verify`) selain Supabase JWT, query `cerria_profiles` memakai `wallet_address` (*case-sensitive*), pertahankan `WARDROBE_SERVER_CATALOG` & tanda tangan HMAC-SHA256 receipt. |
| `/api/live-ops` (`api/live-ops.ts`) | `GET`, `POST` | **Minor** | Perbarui komentar NEAR & daftar CORS domain baru (tetap memakai `LIVE_OPS_ADMIN_EMAILS`). |

### 6.2 Verifikasi Tanda Tangan Wallet Solana (Menggantikan NEP-413)
Privy v3 `useSignMessage({ message: Uint8Array, wallet })` menghasilkan tanda tangan **Ed25519 64-byte** atas pesan teks UTF-8 (standar *Sign-In With Solana* / SIWS ringan):
1. Klien meminta *nonce* dari `GET /api/solana?action=auth_nonce&wallet=<Base58>`.
2. Klien membentuk pesan kanonis terstruktur:
   ```text
   cerria.app wants you to sign in with your Solana account:
   <walletAddress>

   Action: Verify citizen wallet session
   Nonce: <randomHex32>
   Issued At: <ISO8601>
   Expires At: <ISO8601 + 5m>
   ```
3. Pengguna menandatangani via Privy Embedded Wallet (otomatis/tanpa pop-up rumit) atau External Wallet (Phantom/Solflare).
4. Server `POST /api/solana` (`action: 'auth_verify'`) memverifikasi:
   - *Nonce* valid, belum dipakai (*single-use*), dan belum kedaluwarsa.
   - Dekode `walletAddress` Base58 → 32-byte *raw Ed25519 public key* → bungkus dengan prefix ASN.1 DER SPKI (`302a300506032b6570032100` + `pubKey32`).
   - Panggil `crypto.verify(null, Buffer.from(message, 'utf8'), pubKeyObject, Buffer.from(signature64))` menggunakan **Node 22 `node:crypto` bawaan** (nol *native binary dependency*, 100% kompatibel dengan Vercel Serverless).
5. Jika valid, server menerbitkan token sesi bertanda tangan (HMAC-SHA256, masa berlaku 24 jam) yang memverifikasi kepemilikan `walletAddress` pada `wardrobe-purchase`, `city-feed`, `npc-trade`, serta jalur tulis profil/rumah `POST /api/solana` (`action: 'profile_sync'` & `'house_interior_sync'`).

### 6.3 Keamanan Transaksi & Anti-Replay
- **Server-Authoritative Pricing:** Harga item katalog, sewa lot, dan kurs konversi `SOL/USDC → RESPITE` **selalu diverifikasi di server** (klien tidak pernah boleh menentukan harga sendiri).
- **On-Chain Replay Protection:** Setiap transaksi Solana yang diverifikasi di `POST /api/solana` (`action: 'verify_tx'`) mencatat `tx_signature` unik (`UNIQUE` di `cerria_market_transactions.tx_signature`) sehingga 1 tanda tangan transaksi Solana tidak pernah bisa diklaim dua kali.
- **Isolasi Kunci:** Seluruh kunci rahasia (`COINGECKO_API_KEY`, `JUPITER_API_KEY`, `SOLANA_ATTESTER_PRIVATE_KEY`, `KAI_SOLANA_PRIVATE_KEY`, `SESSION_SIGNING_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`) **hanya** hidup di *server environment variables* (tanpa prefix `VITE_`).

### 6.4 Rencana Migrasi Database Supabase
Dibuat 1 berkas migrasi idempoten baru: `supabase/migrations/20261206_migrate_near_to_solana.sql` (dan sinkronisasi `supabase_mvp_schema.sql`):
1. **Standardisasi Kolom Identitas & Transaksi (Idempoten & Case-Sensitive):**
   - `cerria_profiles`: rename `near_account_id` → `wallet_address` (tetap `text UNIQUE NOT NULL CHECK (char_length(wallet_address) BETWEEN 2 AND 64)` — cocok untuk Base58 32–44 char); perbarui `auth_mode CHECK (auth_mode IN ('privy_google_solana', 'solana_wallet', 'guest'))`; perbarui view `cerria_public_profiles`.
   - `cerria_profile_contacts`: rename `near_account_id` → `wallet_address`; perbarui trigger `cerria_profiles_extract_email()` dan RPC `cerria_lookup_account_by_email(p_email)`.
   - `cerria_social_messages`: rename `sender_near_account` → `sender_wallet_address`.
   - `cerria_npc_merchants`: rename `near_wallet_address` → `solana_wallet_address`.
   - `cerria_house_interiors`: rename `owner_near_account` → `owner_wallet_address`; perbarui kebijakan RLS agar merujuk `cerria_profile_contacts.wallet_address`.
   - `cerria_fish_listings`: rename `seller_near_account` → `seller_wallet_address`, rename `tx_hash` → `tx_signature`.
   - `cerria_market_transactions`: rename `actor_near_account` → `actor_wallet_address`, `nep245_token_id` → `collectible_token_id`, `near_tx_hash` → `tx_signature` (tambahkan *partial unique index* `WHERE tx_signature IS NOT NULL` untuk anti-replay!). Perbarui constraint mata uang menjadi:
     `CHECK (currency IN ('CERBUCK', 'CERCOIN', 'RESPITE', 'SOL', 'USDC'))`
     dan kebijakan RLS `INSERT` mensyaratkan `tx_signature IS NOT NULL` untuk `('RESPITE', 'SOL', 'USDC')`.
   - `cerria_gamepass_nfts`: rename `owner_near_account` → `owner_wallet_address`, `sub_account_id` → `embedded_wallet_address`, ubah `network DEFAULT 'devnet'` (`CHECK (network IN ('mainnet-beta', 'devnet'))`).
   - `cerria_base_plots`: rename `claimed_by_near_account` → `claimed_by_wallet_address`.
   - **`public.cerria_city_feed_posts`** (`20261202_create_cerria_city_feed.sql:8`): rename `author_near_account` → `author_wallet_address`.
   - **`public.cerria_letters`** (`20261201_create_cerria_letters.sql`): pertahankan kolom netral `recipient_account` dan `tx_hash` (tampung alamat Base58 Solana *case-sensitive* & signature Solana 88-char; pastikan `CHECK` panjang bila ada mendukung hingga 96 char dan `sanitizeAccountId` mempertahankan kapitalisasi huruf).
   - **Tabel baru `cerria_auth_nonces`:** `(nonce text PRIMARY KEY, wallet_address text NOT NULL, expires_at timestamptz NOT NULL, used_at timestamptz)` dengan RLS terkunci penuh (`REVOKE ALL FROM anon, authenticated`, hanya diakses *service role* oleh `/api/solana`).
   - **Deprekasi:** `DROP TABLE IF EXISTS public.cerria_relayer_spawn_log;` (sisa `api/near-relayer.ts` yang sudah tidak ada).
2. **Jalur Tulis Server-Authorized untuk Profil & Rumah Solana-Only (Menutup Celah RLS):**
   - `supabase_mvp_schema.sql:347-392` mengunci `INSERT`/`UPDATE` RLS pada `cerria_profiles` dan `cerria_house_interiors` khusus untuk peran `authenticated` dengan `auth.jwt() ->> 'email'`. Pengguna **Privy Google Embedded Solana** dan **External Solana Wallet** (Phantom/Solflare, tanpa email & tanpa Supabase Auth JWT) **tidak boleh** diberi kebijakan `anon` terbuka di browser karena rawan *spoofing*.
   - **Solusi Arsitektur:** Pertahankan RLS *browser* tetap ketat (read-only bagi `anon`), dan arahkan seluruh mutasi `cerria_profiles` & `cerria_house_interiors` dari klien ke `POST /api/solana` (`action: 'profile_sync'` & `'house_interior_sync'`). Endpoint memverifikasi *Ed25519 Solana session token* (`Authorization: Bearer <sessionToken>`), memastikan `walletAddress` payload cocok dengan token terverifikasi, lalu melakukan `upsert` ke Supabase memakai `SUPABASE_SERVICE_ROLE_KEY`.
3. **Perbaikan `src/lib/supabaseClient.ts`:**
   - Hapus impor dari `./nearClient` (`L22-26`) dan pindahkan tipe ke `src/lib/solanaTypes.ts`.
   - Perbarui seluruh referensi kolom SQL (termasuk `cerria_city_feed_posts` dan `cerria_letters`) ke nama kolom baru di atas, serta rutekan `upsertPlayerProfile` & `saveHouseInterior` melalui `POST /api/solana`.
   - **KRITIS:** Hapus `.toLowerCase()` pada `sanitizeAccountId` dan seluruh filter `wallet_address` / `recipient_account` (hanya `.trim()`) agar alamat Base58 Solana yang *case-sensitive* tidak pernah terkorupsi saat query/upsert!

### 6.5 Variabel Lingkungan Baru (`.env.example`)
```dotenv
# AI NPC Concierge & Social Chat (Server-side only)
GEMINI_API_KEY=""

# App Hosting & Static 3D Assets
APP_URL=""
REMOTE_ASSETS_BASE_URL="https://raw.githubusercontent.com/CettaC1716/cerria/main/public/assets"

# Supabase (Persistent profiles, social chat, city feed, marketplace & housing)
SUPABASE_URL=""
SUPABASE_ANON_KEY=""
SUPABASE_SERVICE_ROLE_KEY=""
VITE_SUPABASE_URL=""
VITE_SUPABASE_ANON_KEY=""

# CoinGecko API (Server-side only via /api/coingecko — NEVER expose in VITE_*)
COINGECKO_API_KEY=""
# "demo" -> api.coingecko.com (x-cg-demo-api-key) | "pro" -> pro-api.coingecko.com (x-cg-pro-api-key, incl. Analyst Builder Kit)
COINGECKO_API_TIER="demo"

# Solana Network, Treasury & Jupiter Routing
VITE_SOLANA_CLUSTER="mainnet-beta"
VITE_SOLANA_RPC_URL="https://api.mainnet-beta.solana.com"
VITE_SOLANA_WS_URL="wss://api.mainnet-beta.solana.com"
VITE_SOLANA_TREASURY_WALLET=""
VITE_SOLANA_USDC_MINT="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
SOLANA_RPC_URL="https://api.mainnet-beta.solana.com"
SOLANA_TREASURY_WALLET=""
JUPITER_API_KEY=""

# Server-Side Signing, Live-Ops & Security (Server-side only — base58 Ed25519 or HMAC hex)
SOLANA_ATTESTER_PRIVATE_KEY=""
KAI_SOLANA_PRIVATE_KEY=""
WARDROBE_SIGNING_SECRET=""
SESSION_SIGNING_SECRET=""
SUPER_ADMIN_WALLET=""
SUPER_ADMIN_API_KEY=""
LIVE_OPS_ADMIN_EMAILS=""

# Privy Auth (Google OAuth -> Embedded Solana Wallet + External Solana Wallets)
VITE_PRIVY_APP_ID=""
VITE_ENABLE_QC=""
```
*(Catatan Devnet: untuk pengujian gratis sebelum demo mainnet, cukup set `VITE_SOLANA_CLUSTER="devnet"`, `VITE_SOLANA_RPC_URL="https://api.devnet.solana.com"`, dan `VITE_SOLANA_USDC_MINT="4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"`.)*

---

## 7. Roadmap Implementasi Bertahap & Strategi Verifikasi

### 7.1 Fase Implementasi Terurut (Phase 1 – Phase 7)

#### Phase 1 — Fondasi Build, Konfigurasi Solana & Ekstraksi Helper
- **File target:** `package.json`, `vite.config.ts`, `vercel.json`, `.env.example`, `.gitignore`, `api/remote-assets-proxy.ts` → `api/_remote-assets-proxy.ts`, `src/lib/apiUrl.ts` *(baru)*, `src/lib/solanaConfig.ts` *(baru)*, `src/lib/solanaTypes.ts` *(baru)*, `src/lib/cityFeedService.ts`, `src/lib/liveOpsConfig.ts`, `src/game/npcTextChat.ts`, `src/game/shopRentalClient.ts`.
- **Pekerjaan:** Instal `@solana/kit`, `@solana-program/system`, `@solana-program/token`, `@solana-program/memo`, `bs58`; rename `api/remote-assets-proxy.ts` → `api/_remote-assets-proxy.ts`; hapus 4 stub Solana & `@hot-labs/near-connect` dari `vite.config.ts`; tambahkan stub dev `@privy-io/react-auth/solana` saat `!hasValidPrivyAppId`; tambahkan paket Solana + `@privy-io/react-auth/solana` ke `optimizeDeps.include` (karena `noDiscovery: true`); salin semua server env var dari `loadEnv` ke `process.env`; ekstrak `resolveApiUrl`; mount `/api/coingecko` & `/api/live-ops` di Vite dev middleware; tambahkan header CORS Blinks di `vercel.json`.
- **Acceptance Criteria:** `npm run lint` dan `npm run build` lolos bersih; `curl http://localhost:3000/api/coingecko?action=markets` mengembalikan JSON CoinGecko asli dengan API key dari `.env` di dev lokal; jumlah berkas routable di `api/` = 9.

#### Phase 2 — Proxy CoinGecko API Lengkap, Utilitas Safety Score & Atribusi Lokal
- **File target:** `api/coingecko.ts`, `src/lib/coingecko.ts`, `src/lib/tokenSafetyScore.ts` *(baru)*, `src/components/CoinGeckoAttributionBadge.tsx` *(baru)*, `public/assets/branding/coingecko-logo.svg`, `public/assets/branding/geckoterminal-logo.svg`, `src/lib/coingecko.test.ts` *(baru)*, `src/lib/tokenSafetyScore.test.ts` *(baru)*.
- **Pekerjaan:** Implementasi seluruh aksi proxy (`markets`, `simple_price`, `token_prices`, `token`, `token_info`, `token_check`, `ohlcv` berbasis pool di Demo & token opsional di Pro, `pool_trades`, `trending`, `new_pools`, `search`, `top_holders` khusus Pro/Analyst), *in-flight deduplication*, caching, dan *backoff 429*. Bangun penerjemah metrik keamanan token bahasa sehari-hari.
- **Acceptance Criteria:** Semua endpoint teruji terhadap token Solana asli (`SOL`, `JUP`, `BONK`, dan 1 mint *long-tail*); degradasi halus saat memakai Demo key (nol error 403/10010/10011).

#### Phase 3 — Auth Privy Solana, Wallet Core, `api/solana.ts` & Penghapusan `nearClient.ts`
- **File target:** `src/lib/privyAuthBridge.tsx`, `src/lib/solanaClient.ts` *(baru)*, `src/lib/solanaPay.ts` *(baru)*, `src/components/SolanaWalletModal.tsx` *(baru)*, `api/solana.ts` *(baru — `auth_nonce`, `auth_verify`, `profile_sync`, `house_interior_sync`)*, `src/lib/pendingWalletTxQueue.ts`, `src/components/InGameWalletConfirmModal.tsx`, `src/lib/phoneHomeCityNews.ts`, `src/components/WalletCurrencyCardStack.tsx`, `src/components/PersonalWalletPanel.tsx`, `src/App.tsx`; **hapus** `src/lib/nearClient.ts`, `src/components/NearWalletSelectorModal.tsx`, `src/assets/nearProtocolLogoDataUri.ts`.
- **Pekerjaan:** Aktifkan Privy Embedded Solana Wallet + External Solana Wallets (`@privy-io/react-auth/solana`, tetap *lazy dynamic import* di dalam `PrivyErrorBoundary`); bangun sesi Ed25519 & jalur tulis profil/rumah via `/api/solana` (mount juga di `vite.config.ts`); ganti seluruh state & UI wallet dari NEAR → SOL/USDC + USD CoinGecko.
- **Acceptance Criteria:** Login Google otomatis menghasilkan alamat Solana Base58 valid; Phantom/Solflare dapat terhubung, menandatangani pesan autentikasi, dan menyimpan profil ke Supabase; zero impor `nearClient` tersisa di repositori.

#### Phase 4 — CERRIA OS `Token Check`, Overhaul DEX (OHLCV Asli + Jupiter) & Pay with Any Token + Blinks
- **File target:** `api/solana.ts` *(tambah `verify_tx`, `jupiter_quote`, `jupiter_swap`, `jupiter_execute`)*, `api/actions/[kind].ts` *(baru — menangani `pay` & `listing`)*, `public/actions.json` *(baru)*, `src/components/SmartphoneOsModal.tsx`, `src/components/DexMarketplaceModal.tsx`, `src/components/CityTransitKioskModal.tsx`, `src/components/ChatTransactionWidgets.tsx`, `src/components/NpcMerchantAndHouseModal.tsx`, `src/lib/solanaTxVerification.ts` *(baru, menggantikan `catalogPurchaseVerification.ts`)*.
- **Pekerjaan:** Upgrade Home Widget 3 (*Solana Pulse* + 7d sparkline + *Market Mood* dengan kontainer non-`<button>` agar tautan atribusi valid); bangun aplikasi 1-layar `Token Check`; ganti *candles* sintetis di `DexMarketplaceModal` dengan OHLCV + trades CoinGecko asli + swap Jupiter dua arah; integrasikan *Pay with Any Token* & Solana Pay QR + tombol *Share Blink* (mount `/api/actions/*` di `vite.config.ts`).
- **Acceptance Criteria:** Menempel alamat mint *long-tail* di `Token Check` memunculkan kartu keamanan bahasa manusia < 2 detik; grafik DEX menampilkan candle CoinGecko asli; swap/pembayaran menghasilkan transaksi Solana terverifikasi di Solscan; `/actions.json` & `/api/actions/pay` valid secara spesifikasi Solana Actions; total fungsi serverless Vercel di `api/` = **11 (`<= 12`)**.

#### Phase 5 — Rebrand UI Menyeluruh, Ekonomi In-Game & Migrasi Backend + Supabase
- **File target:** `index.html`, `metadata.json`, `src/lib/cerriaBrand.ts`, `src/assets/solanaBrandAssets.ts` *(baru)*, `src/components/HanaTesterPassCard.tsx`, `LotRentalModal.tsx`, `UrbanScooterShowroomModal.tsx`, `RealEstateCatalogModal.tsx`, `ShopStorefrontTabletModal.tsx`, `ShorelineCatchShowcaseModal.tsx`, `HarborFishMarketPanel.tsx`, `TacticalKioskModal.tsx`, `CharacterProfileModal.tsx`, `CityFeedModal.tsx`, `SocialChatModal.tsx`, `myThingsRules.ts`, `src/game/*` (pricing, atelier, rental, scooter, fishing, missions, rules, types, arena), `api/_attester.ts`, `api/fish-attest.ts`, `api/shop-rent-quote.ts`, `api/npc-trade.ts`, `api/npc-agent.ts`, `api/city-feed.ts`, `api/wardrobe-purchase.ts`, `api/live-ops.ts`, `src/lib/supabaseClient.ts`, `supabase_mvp_schema.sql`, `supabase/migrations/20261206_migrate_near_to_solana.sql` *(baru)*.
- **Pekerjaan:** Selesaikan rebrand & migrasi tipe/ekonomi; jalankan migrasi SQL Supabase (termasuk `cerria_city_feed_posts` & dukungan Base58 pada `cerria_letters`); hapus seluruh `.toLowerCase()` pada alamat Solana (termasuk `api/city-feed.ts:324,326` & `api/shop-rent-quote.ts:67,69`); injeksikan konteks pasar CoinGecko ke `api/npc-agent.ts` & `api/shop-rent-quote.ts`; tambahkan misi harian `check_market_pulse`.
- **Acceptance Criteria:** `grep -riE "buddiesblitz|nearblocks|NEP-141|NEP-171|NEP-245|NEP-413|yoctoNEAR|hot-labs"` pada `src/` dan `api/` mengembalikan **0 hasil**; profil, rumah, surat (`cerria_letters`), feed (`cerria_city_feed_posts`), & transaksi tersimpan utuh di Supabase dengan alamat Base58 *case-sensitive*.

#### Phase 6 — Pembaruan Unit Tests, Audit Keamanan & Verifikasi End-to-End
- **File target:** Seluruh 21 file test eksisting yang direfaktor + 4 file test baru (`coingecko.test.ts`, `tokenSafetyScore.test.ts`, `solanaClient.test.ts`, `solanaAuth.test.ts`).
- **Pekerjaan:** Jalankan suite lengkap (`npm run lint`, `npm test`, `npm run build`), verifikasi tidak ada kunci rahasia di git history/bundle, uji *smoke test* browser (Desktop + Mobile viewport) untuk Google Embedded Wallet, Phantom, Token Check, DEX OHLCV, Jupiter Swap, Pay with Any Token, dan Solana Blink.
- **Acceptance Criteria:** 100% test lolos, `tsc --noEmit` nol error, `vite build` nol error, nol *console error* pada alur utama.

#### Phase 7 — Dokumentasi Submission Hackathon, Aset Demo & Deploy Produksi
- **File target:** `README.md`, `docs/LIVE_OPS_AND_SECURITY_ARCHITECTURE.md`, screenshot/GIF demo (2–4 berkas).
- **Pekerjaan:** Tulis `README.md` sesuai daftar periksa Superteam Earn (Setup + `.env.example`, *"How CoinGecko API is used"*, *"How Solana is used"*, *"Built Starting Dec 1, 2026"*, 2–4 screenshot/GIF); deploy ke Vercel Production dengan kunci Analyst CoinGecko; rekam video demo ≤ 3 menit.
- **Acceptance Criteria:** Live URL dapat diakses publik tanpa login wajib untuk eksplorasi + transaksi/data berjalan nyata *end-to-end*.

### 7.2 Strategi Verifikasi & Pengujian
1. **Static & Type Safety:** `npm run lint` (`tsc --noEmit`) + pemeriksaan `grep` untuk memastikan nol sisa NEAR/NEP/NearBlocks/API key bocor.
2. **Unit Tests (`npm test` via `tsx --test`):**
   - `coingecko.test.ts`: validasi pemisahan Demo vs Pro URL/header, validasi regex Base58, *cache hit*, dan *fallback 429*.
   - `tokenSafetyScore.test.ts`: pengujian deterministik *verdict* (`Looks Healthy` vs `Check Carefully` vs `High Risk`) untuk kombinasi `mint_authority`, `freeze_authority`, `is_honeypot`, `reserveUsd`, dan konsentrasi *top 10 holders*.
   - `solanaAuth.test.ts` & `solanaTxVerification.test.ts`: pengujian nyata verifikasi tanda tangan Ed25519 via `node:crypto` + verifikasi parsing transaksi SPL/USDC & proteksi *replay*.
   - `cerriaBrand.test.ts`, `pendingWalletTxQueue.test.ts`, `phoneHomeCityNews.test.ts`, `cerriaRules.test.ts`, dll.
3. **E2E Manual Smoke Matrix (sebelum rekam demo):**
   - *Flow 1 (Onboarding):* Guest tour → Sign in with Google → Privy membuat Embedded Solana Wallet otomatis → alamat tampil di CERRIA OS.
   - *Flow 2 (Pre-Swap Token Check):* Buka CERRIA OS → tap *Solana Pulse* → cek 1 token *long-tail* trending & tempel 1 alamat mint → tampil kartu keamanan bahasa manusia + logo atribusi CoinGecko/GeckoTerminal.
   - *Flow 3 (DEX & Swap):* Tap `"Open in DEX"` → grafik OHLCV CoinGecko & *Recent Trades* termuat asli → lakukan swap kecil di Solana via Jupiter → klik tautan bukti di Solscan.
   - *Flow 4 (Pay with Any Token & Blink):* Buka toko/lot rent/harbor market → pilih item → lihat harga USD *live* CoinGecko → bayar memakai SOL/USDC/token SPL lain via `InGameWalletConfirmModal` → klik `"Share Blink"` dan uji preview di `dial.to`.

### 7.3 Storyboard Video Demo Hackathon (Maksimal 3 Menit)
| Waktu | Adegan & Alur Layar | Pesan Kunci untuk Juri |
|---|---|---|
| **0:00 – 0:25** | **Hook & Onboarding:** Layar Hero Cerria (badge Solana + CoinGecko) → klik `PLAY NOW` → `Continue with Google` → langsung masuk kota 3D dengan Privy Embedded Solana Wallet (tanpa *seed phrase*). | *"Mainstream 3D consumer city on Solana — zero crypto friction, real wallet in 1 click."* |
| **0:25 – 1:05** | **CERRIA OS — Solana Pulse & Pre-Swap Token Check:** Buka Smartphone → tunjukkan widget *Solana Market Pulse* (sparkline 7d + *Market Mood* + logo CoinGecko) → tap masuk aplikasi **Token Check** → klik 1 token *long-tail* tren & tempel 1 alamat mint Solana → tampil *Safety Card* bahasa manusia (likuiditas, *mint/freeze authority*, konsentrasi *holder*). | *"Heavy CoinGecko Onchain security & liquidity checks happen in code; everyday users get a 3-second plain-English answer."* |
| **1:05 – 1:50** | **Plaza DEX — Live CoinGecko OHLCV + Jupiter Swap:** Klik `"Open in DEX"` → tunjukkan grafik candlestick OHLCV & *live trades* asli dari CoinGecko/GeckoTerminal → lakukan swap cepat via Jupiter → klik bukti transaksi di **Solscan**. | *"Real CoinGecko Onchain charts paired with real Solana execution — no synthetic data, no bloated 10-tab dashboard."* |
| **1:50 – 2:35** | **Pay with Any Token + Solana Blinks + Economy:** Jalan ke toko/kios sewa lot atau pasar ikan → lihat harga `RESPITE` dengan ekuivalen USD *live* CoinGecko → pilih bayar dengan SOL/USDC/SPL via `InGameWalletConfirmModal` (biaya `< $0.001`) → klik `"Share Blink"` dan tampilkan kartu Solana Action di `dial.to`. | *"Everyday commerce in Cerria: transparent USD pricing via CoinGecko, pay with any Solana token, and shareable Solana Blinks."* |
| **2:35 – 3:00** | **Penutup & Misi Harian:** Tunjukkan misi harian *"Check Today's Solana Pulse"* + AI Concierge Hana yang memberi info pasar singkat tanpa jargon + layar ringkasan arsitektur (Solana + CoinGecko API + GitHub & Live URL). | *"Built for daily consumer utility on Solana, powered by CoinGecko Long-Tail Data."* |
