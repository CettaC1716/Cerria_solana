# Cerria Live-Ops & Solana Security Architecture

Panduan arsitektur & operasional harian untuk mengelola **Cerria : Social Games** tanpa perlu push git berulang kali, sambil memisahkan secara tegas antara **Live-Ops (Web2)**, **Autentikasi Sesi Solana (Ed25519)**, dan **Kunci Dana Treasury (Web3 Solana)**.

---

## 1. Peta Arsitektur (Pemisahan Wewenang / Least Privilege)

```mermaid
flowchart LR
  subgraph Admin["Admin Operasional"]
    SB["Supabase Dashboard (Login + 2FA)"]
    WEB["Cerria Live-Ops Modal (?admin=1)"]
  end

  subgraph Web2["Layer Web2 Live-Ops (NOL Akses ke Solana Keys)"]
    LIVEOPS["Vercel /api/live-ops\n(Verifikasi Supabase JWT / X-Admin-Key)"]
    DB[("Supabase\nceria_live_ops_config\n+ cerria_live_ops_audit_logs\n+ cerria_auth_nonces")]
  end

  subgraph Players["Pemain di Browser"]
    APP["Cerria Client\n(Privy Embedded Solana / Phantom / Solflare)"]
  end

  subgraph SolanaAPI["Layer Backend Solana Terverifikasi (Server Only)"]
    SOLAPI["Vercel /api/solana\n(Ed25519 SIWS, verify_tx, Jupiter,\nprofile_sync, house_interior_sync)"]
    CGAPI["Vercel /api/coingecko\n(Proxy Demo/Pro + Cache + Backoff)"]
    BLINKS["Vercel /api/actions/[kind]\n(Solana Actions v2.1.3 / Blinks)"]
  end

  subgraph Web3["Layer Web3 Solana On-Chain (Terpisah Total)"]
    TREASURY["SOLANA_TREASURY_WALLET\n(Mainnet: Squads Multisig M-of-N)"]
    RPC["Solana RPC (Mainnet / Devnet)"]
  end

  SB -->|"Edit langsung (2FA)"| DB
  WEB -->|"Bearer JWT + Audit"| LIVEOPS
  LIVEOPS -->|"service_role (Server Only)"| DB
  DB -->|"Public Read (RLS)"| APP
  APP -->|"Ed25519 Session Token"| SOLAPI
  SOLAPI -->|"service_role (Verified Wallet)"| DB
  SOLAPI --> RPC
  APP --> CGAPI
  BLINKS --> RPC
  APP -.->|"Tidak pernah lewat Live-Ops"| TREASURY
```

### Prinsip Keamanan Utama
1. **Isolasi Total Live-Ops vs Kunci Solana:**
   - **`api/live-ops.ts` TIDAK PERNAH mengimpor atau membaca `SOLANA_ATTESTER_PRIVATE_KEY`, `KAI_SOLANA_PRIVATE_KEY`, maupun `SESSION_SIGNING_SECRET`**. Kalaupun sesi web admin bermasalah, dana Treasury Solana tetap 100% aman.
   - Seluruh berkas di `api/` **100% self-contained** (nol impor `../src/`) dan terkonsolidasi menjadi tepat **11 fungsi serverless Vercel** (`<= 12` batas Vercel Hobby; berkas internal `api/_attester.ts` dan `api/_remote-assets-proxy.ts` diawali `_` sehingga tidak di-route).
2. **Row Level Security (RLS) & Jalur Tulis Server-Authorized (`api/solana.ts`):**
   - Tabel `cerria_live_ops_config`: publik hanya boleh `SELECT`; nol policy `INSERT/UPDATE/DELETE` untuk `anon` atau `authenticated`.
   - Tabel `cerria_live_ops_audit_logs` & `cerria_auth_nonces`: **tertutup total** (`REVOKE ALL FROM anon, authenticated`), hanya dapat diakses `service_role` di sisi server.
   - Tabel `cerria_profiles` & `cerria_house_interiors`: tetap mengunci penulisan browser untuk `anon` agar bebas *spoofing*. Pemain dengan **Privy Google Embedded Solana Wallet** atau **External Solana Wallet** (Phantom/Solflare, tanpa Supabase email JWT) melakukan autentikasi via **Sign-In With Solana (Ed25519)** di `api/solana.ts` (`auth_nonce` → `auth_verify`, verifikasi asli Node 22 `node:crypto` + `bs58` case-preserving), lalu mengirim mutasi melalui `POST /api/solana` (`action: 'profile_sync'` / `'house_interior_sync'`) dengan header `Authorization: Bearer <solanaSessionToken>`. Server memverifikasi tanda tangan HMAC-SHA256 token + kecocokan eksak (case-sensitive) `walletAddress` sebelum menulis ke Supabase dengan `SUPABASE_SERVICE_ROLE_KEY`.
3. **Anti-Replay On-Chain & Case-Preserving Base58:**
   - Setiap alamat wallet Solana (32-byte Base58) dan tanda tangan transaksi (64-byte Base58) **wajib mempertahankan huruf besar/kecil** (dilarang keras memanggil `.toLowerCase()` di `api/city-feed.ts`, `api/shop-rent-quote.ts`, `api/solana.ts`, `src/lib/supabaseClient.ts`, maupun SQL).
   - `cerria_market_transactions` menerapkan *partial unique index* (`idx_cerria_market_tx_unique_signature` `WHERE tx_signature IS NOT NULL`) sehingga satu `tx_signature` Solana yang sudah diverifikasi via `getTransaction` di `/api/solana` (`verify_tx`) tidak pernah bisa diklaim dua kali.
4. **Validasi Admin Live-Ops:**
   - `/api/live-ops` memverifikasi token JWT Supabase ke `${SUPABASE_URL}/auth/v1/user` lalu mencocokkan emailnya terhadap `LIVE_OPS_ADMIN_EMAILS` (atau fallback `X-Admin-Key` timing-safe terhadap `SUPER_ADMIN_API_KEY`). Setiap perubahan mencatat audit log otomatis di `cerria_live_ops_audit_logs`.

---

## 2. Setup Awal (Cukup Dilakukan 1 Kali)

### A. Jalankan Migrasi SQL di Supabase
1. Buka **Supabase Dashboard** → **SQL Editor**.
2. Jalankan migrasi berikut secara berurutan (semuanya **idempoten**):
   - `supabase/migrations/20261202_cerria_live_ops.sql` (tabel Live-Ops & audit log)
   - `supabase/migrations/20261206_migrate_near_to_solana.sql` (kolom Solana Base58 case-sensitive, index anti-replay `tx_signature`, tabel `cerria_auth_nonces`, dan pembaruan RLS)
3. Pastikan tabel `cerria_live_ops_config` memiliki baris `id = 'default'`.

### B. Konfigurasi Environment Variables di Vercel
Buka **Vercel Dashboard** → **Settings → Environment Variables** (lihat daftar lengkap di `.env.example`):
- **Live-Ops Admin:** `LIVE_OPS_ADMIN_EMAILS` (daftar email admin dipisah koma) dan opsional `SUPER_ADMIN_API_KEY` + `SUPER_ADMIN_WALLET` (alamat Base58 Solana persis sesuai kapitalisasi).
- **CoinGecko API (Server Only):** `COINGECKO_API_KEY` + `COINGECKO_API_TIER` (`"demo"` atau `"pro"` untuk kunci Analyst Builder Kit). **Jangan pernah** memberi prefix `VITE_`.
- **Solana & Signing (Server Only):** `SOLANA_RPC_URL`, `SOLANA_TREASURY_WALLET`, `JUPITER_API_KEY`, `SESSION_SIGNING_SECRET`, `SOLANA_ATTESTER_PRIVATE_KEY`, `KAI_SOLANA_PRIVATE_KEY`, `WARDROBE_SIGNING_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`.
- **Client Public Vars (`VITE_*`):** `VITE_SOLANA_CLUSTER` (`mainnet-beta` / `devnet`), `VITE_SOLANA_RPC_URL`, `VITE_SOLANA_WS_URL`, `VITE_SOLANA_TREASURY_WALLET`, `VITE_SOLANA_USDC_MINT`, `VITE_PRIVY_APP_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

---

## 3. Cara Operasional Harian (Tanpa Push Git!)

Kamu punya **2 cara** yang sama-sama instan:
- **Cara 1 (Paling Aman — Supabase Dashboard):** buka Table Editor → `cerria_live_ops_config` → edit baris `default` → Save.
- **Cara 2 (Paling Cepat — Web Admin Modal):** buka `https://cerria-social-games.vercel.app/?admin=1` → ubah setting → klik **Save Live Changes**.

### A. Menyalakan / Mematikan Maintenance Mode
- Ubah `maintenance_enabled` menjadi **`true`** (dan isi `maintenance_title`, `maintenance_message`, `maintenance_eta`).
- Semua pemain akan melihat layar **Under Maintenance** dengan tombol **Retry Connection**, sementara admin tetap dapat mengakses `?admin=1`.

### B. Menyembunyikan / Menarik Produk Katalog (Soft-Hide)
Ubah map `catalog_visibility` dengan format `{"<item_id>": "<status>"}`:

| Status | Tampil di Toko? | Tampil di Wardrobe / My Things Pemilik Lama? | Kegunaan |
| :--- | :---: | :---: | :--- |
| **`active`** *(default)* | Ya | Ya | Dijual normal |
| **`hidden`** | Tidak | Tidak | Item baru masih WIP / belum rilis |
| **`retired`** | Tidak | **Tetap ada!** | Berhenti dijual / edisi musiman berakhir — pemilik lama tetap bisa pakai |
| **`disabled`** | Tidak | Tidak | Darurat jika ada bug mesh 3D sambil diperbaiki |

### C. Pengumuman Live (Announcement Banner)
- Isi `announcement_text` (maks 180 karakter) dan pilih `announcement_tone` (`info`, `event`, atau `warning`). Kosongkan untuk menyembunyikan banner.

---

## 4. Aturan Emas Mengganti Asset 3D (`.glb`) & Katalog

Kepemilikan pemain di `cerria_profiles.owned_token_ids` dan catatan transaksi Solana (`cerria_market_transactions.collectible_token_id`) terikat pada **`id` / `sku_id`** (bukan nama tampilan atau nama file `.glb`).

- **Aman diubah kapan saja:** file `.glb`, `name`, `description`, harga, thumbnail, `glbPath`.
- **JANGAN diubah setelah ada pemain yang memiliki item tersebut:** `id` / `sku_id` (contoh: `tatami_tea_table`, `sakura_bonsai_pot`, `bl_bl_f_o1_skirt`).

---

## 5. Checklist Keamanan Solana (Devnet → Mainnet)

1. **Isolasi Keypair per Fungsi (Least Privilege):**
   - **`SOLANA_TREASURY_WALLET` (Mainnet):** Gunakan **Squads Multisig ($M$-of-$N$)** sebagai alamat penerima dana; jangan pernah menaruh *private key* Treasury utama di environment variable server!
   - **`SOLANA_ATTESTER_PRIVATE_KEY`:** Keypair Ed25519 terpisah hanya untuk menandatangani quote sewa lot (`cerria-lot-rent-v2`) dan atestasi ikan (`cerria-fish-mint-v2`), tanpa saldo besar.
   - **`KAI_SOLANA_PRIVATE_KEY`:** Hot wallet operasional terisolasi untuk agen Kai (`api/npc-trade.ts`) dengan batas risiko keras di server (`CAPS.perTx = 250`, `CAPS.daily = 1000`, `CAPS.reserveFloor = 500`, *circuit breaker* penurunan harian `10%`, *profit lock* `50%`).
2. **Batas Slippage & Validasi Server-Side:**
   - `/api/solana` (`jupiter_quote`) menjepit `slippageBps <= 300` untuk mencegah *sandwich attack* dan menolak alamat mint non-Base58.
   - `/api/shop-rent-quote` selalu menghitung harga `SOL` & `USDC` di sisi server dari harga spot CoinGecko *live* (klien tidak pernah dapat mengubah harga).
3. **CORS & Header Solana Actions (`vercel.json`):**
   - `/actions.json` dan `/api/actions/:path*` melayani header standar `X-Action-Version: 2.1.3` dan `X-Blockchain-Ids` tanpa membuka CORS wildcard pada endpoint admin `/api/live-ops` maupun `/api/wardrobe-purchase`.
4. **Pipeline Rilis Terverifikasi:**
   - Pastikan `npm run lint && npm test && npm run build` lolos 100% dan tidak ada rahasia/API key di git sebelum push ke produksi.

---

## 6. Anggaran & Lokasi File Backend (`api/` — 11 Fungsi Vercel Hobby)
- **Internal Helpers (bukan route Vercel):** `api/_attester.ts`, `api/_remote-assets-proxy.ts`
- **11 Routable Serverless Functions:**
  1. `api/coingecko.ts` — Proxy CoinGecko v3 + Onchain Solana (Demo/Pro/Keyless)
  2. `api/solana.ts` — Router Solana (SIWS Ed25519 auth, `verify_tx`, Jupiter Swap, `profile_sync`, `house_interior_sync`)
  3. `api/actions/[kind].ts` — Solana Actions / Blinks (`pay` & `listing`, dipetakan oleh `public/actions.json`)
  4. `api/live-ops.ts` — Web2 Live-Ops config & audit log (`src/lib/liveOpsConfig.ts`, `src/components/LiveOpsAdminModal.tsx`)
  5. `api/shop-rent-quote.ts` — Quote sewa lot komersial berbasis CoinGecko + tanda tangan Ed25519
  6. `api/fish-attest.ts` — Atestasi tangkapan ikan Ed25519
  7. `api/npc-agent.ts` — AI Concierge Hana/Kai/Nadia dengan grounding CoinGecko live
  8. `api/npc-chat.ts` — Obrolan sosial NPC bebas jargon
  9. `api/npc-trade.ts` — Autonomous Treasury Agent Kai di Solana
  10. `api/city-feed.ts` — City Feed persisten berbasis `wallet_address` case-preserving
  11. `api/wardrobe-purchase.ts` — Pembelian katalog wardrobe otoritatif (Solana session / Supabase JWT + HMAC receipt)
- **Migrasi SQL:** `supabase/migrations/20261202_cerria_live_ops.sql`, `supabase/migrations/20261206_migrate_near_to_solana.sql`, `supabase_mvp_schema.sql`
