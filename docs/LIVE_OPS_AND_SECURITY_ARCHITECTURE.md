# Cerria Live-Ops & Security Architecture

Panduan arsitektur & operasional harian untuk mengelola **Cerria : Social Games** tanpa perlu push git berulang kali, sambil memisahkan secara tegas antara **Live-Ops (Web2)** dan **Kunci Dana / Smart Contract (Web3 NEAR)**.

---

## 1. Peta Arsitektur (Pemisahan Wewenang / Least Privilege)

```mermaid
flowchart LR
  subgraph Admin["Admin Operasional (Kamu)"]
    SB["Supabase Dashboard (Login + 2FA)"]
    WEB["Cerria Live-Ops Modal (?admin=1)"]
  end

  subgraph Web2["Layer Web2 Live-Ops (NOL Akses ke NEAR Keys)"]
    API["Vercel /api/live-ops\n(Verifikasi Supabase JWT / Admin Key)"]
    DB[("Supabase\nceria_live_ops_config\n+ cerria_live_ops_audit_logs")]
  end

  subgraph Players["Pemain di Browser"]
    APP["Cerria Client\n(GET /api/live-ops tiap 60 dtk)"]
  end

  subgraph Web3["Layer Web3 On-Chain (Terpisah Total)"]
    TREASURY["treasury.cerria-social.testnet\n(Mainnet: Multisig M-of-N)"]
    ASSETS["assets.cerria-social.testnet\n(NFT Deed & Atelier Drop)"]
  end

  SB -->|"Edit langsung (2FA)"| DB
  WEB -->|"Bearer JWT + Audit"| API
  API -->|"service_role (Server Only)"| DB
  DB -->|"Public Read (RLS)"| APP
  APP -.->|"Tidak pernah lewat Live-Ops"| TREASURY
  APP -.->|"Tidak pernah lewat Live-Ops"| ASSETS
```

### Prinsip Keamanan Utama
- **`api/live-ops.ts` TIDAK PERNAH mengimpor atau membaca `NEAR_MASTER_PRIVATE_KEY`**. Kalaupun suatu saat sesi web admin bermasalah, dana Treasury dan Smart Contract NEAR tetap 100% aman.
- **Row Level Security (RLS)**:
  - Tabel `cerria_live_ops_config`: pemain umum hanya boleh `SELECT` (baca). **Tidak ada policy `INSERT/UPDATE/DELETE` untuk `anon` atau `authenticated`**.
  - Tabel `cerria_live_ops_audit_logs`: **tertutup total** untuk publik — setiap perubahan dari `/api/live-ops` otomatis mencatat `actor_email`, `previous_config`, `next_config`, dan waktu perubahan.
- **Validasi Server-Side**: `/api/live-ops` memverifikasi token JWT Supabase secara langsung ke `${SUPABASE_URL}/auth/v1/user` lalu mencocokkan emailnya dengan env server `LIVE_OPS_ADMIN_EMAILS` (atau fallback `X-Admin-Key` timing-safe terhadap `SUPER_ADMIN_API_KEY`).

---

## 2. Setup Awal (Cukup Dilakukan 1 Kali)

### A. Jalankan Migrasi SQL di Supabase
1. Buka **Supabase Dashboard** → project `penfodwizsqxitafhfcf` → **SQL Editor**.
2. Copy-paste isi file `supabase/migrations/20261202_cerria_live_ops.sql` lalu klik **Run**.
3. Pastikan tabel `cerria_live_ops_config` sudah berisi 1 baris dengan `id = 'default'`.

### B. Tambahkan Email Admin di Vercel (Rekomendasi)
1. Buka **Vercel Dashboard** → project `cerria-social-games` → **Settings → Environment Variables**.
2. Tambahkan variabel baru (Environment: **Production**):
   - **Key**: `LIVE_OPS_ADMIN_EMAILS`
   - **Value**: email akun Supabase/login kamu (contoh: `emailkamu@gmail.com`; pisahkan dengan koma jika lebih dari satu).
3. Redeploy 1 kali agar env terbaca. Setelah itu kamu cukup login biasa di Cerria lalu buka `?admin=1` tanpa perlu mengetik secret key.

---

## 3. Cara Operasional Harian (Tanpa Push Git!)

Kamu punya **2 cara** yang sama-sama instan:
- **Cara 1 (Paling Aman — Supabase Dashboard)**: buka Table Editor → `cerria_live_ops_config` → edit baris `default` → Save.
- **Cara 2 (Paling Cepat — Web Admin Modal)**: buka `https://cerria-social-games.vercel.app/?admin=1` → ubah setting → klik **Save Live Changes**.

### A. Menyalakan / Mematikan Maintenance Mode
- Ubah `maintenance_enabled` menjadi **`true`** (dan isi `maintenance_title`, `maintenance_message`, `maintenance_eta`).
- Semua pemain yang membuka game atau sedang aktif akan melihat layar **Under Maintenance** dengan tombol **Retry Connection**.
- Selama maintenance, kamu tetap bisa membuka `https://cerria-social-games.vercel.app/?admin=1` untuk mematikannya kembali (`false`).

### B. Menyembunyikan / Menarik Produk Katalog (Soft-Hide)
Ubah map `catalog_visibility` dengan format `{"<item_id>": "<status>"}` (atau klik badge status di tab **Catalog Visibility** pada `?admin=1`).

| Status | Tampil di Toko? | Tampil di Wardrobe / My Things Pemilik Lama? | Kegunaan |
| :--- | :---: | :---: | :--- |
| **`active`** *(default)* | Ya | Ya | Dijual normal |
| **`hidden`** | Tidak | Tidak | Item baru masih WIP / belum rilis |
| **`retired`** | Tidak | **Tetap ada!** | Berhenti dijual / edisi musiman berakhir — pemilik lama tetap bisa pakai |
| **`disabled`** | Tidak | Tidak | Darurat jika ada bug mesh 3D sambil diperbaiki |

Contoh JSON `catalog_visibility` di Supabase:
```json
{
  "bl_bl_f_o1_skirt": "retired",
  "atelier_noir_set": "hidden"
}
```

### C. Pengumuman Live (Announcement Banner)
- Isi kolom `announcement_text` (maks 180 karakter) dan pilih `announcement_tone` (`info`, `event`, atau `warning`).
- Kosongkan `announcement_text` untuk menyembunyikan banner.

---

## 4. Aturan Emas Mengganti Asset 3D (`.glb`) & Katalog

Kepemilikan pemain di database (`cerria_profiles.owned_token_ids`) dan bukti on-chain NEAR terikat pada **`id` / `sku_id`** (bukan nama tampilan atau nama file `.glb`).

- **Aman diubah kapan saja**:
  - Isi file `.glb` di `public/assets/outfit/` atau `public/assets/houses/`
  - Nama tampilan (`name`), deskripsi (`description`), harga, thumbnail, `glbPath`
- **JANGAN diubah setelah ada pemain yang memiliki item tersebut**:
  - `id` / `sku_id` (contoh: `tatami_tea_table`, `sakura_bonsai_pot`, `bl_bl_f_o1_skirt`)

---

## 5. Checklist Keamanan NEAR (Testnet → Mainnet)

Mengacu pada dokumentasi resmi NEAR ([Access Keys](https://docs.near.org/protocol/access-keys) & [Smart Contract Security Checklist](https://docs.near.org/smart-contracts/security/checklist)):

1. **Pisahkan `Full Access Key` (FAK) vs `Function-Call Key` (FCK)**
   - Backend relayer / dApp hanya memegang **FCK** yang dibatasi ke method tertentu pada 1 kontrak — tidak bisa menguras saldo NEAR atau mengganti kode kontrak.
   - **FAK** tidak pernah ditaruh di kode frontend atau panel admin web.
2. **Multisig untuk Mainnet**
   - Sebelum peluncuran Mainnet, pindahkan kepemilikan `treasury.cerria-social.near` dan `assets.cerria-social.near` ke kontrak **Multisig ($M$-of-$N$, misal 2-dari-3 perangkat/wallet)**.
3. **Pengaman Smart Contract**
   - Wajibkan `1 yoctoNEAR` deposit pada method admin sensitif agar wallet selalu memaksa konfirmasi penuh.
   - Terapkan `2-step ownership transfer` (`propose_admin` → `accept_admin`) untuk mencegah salah ketik alamat admin.
4. **Pemisahan Environment (`dev` vs `main`)**
   - Eksperimen & QA dilakukan di lokal / branch `dev`, lalu hanya rilis yang sudah lolos `npm run lint && npm test && npm run build` yang di-push ke `main` (Production).

---

## 6. Lokasi File Terkait
- Migrasi SQL: `supabase/migrations/20261202_cerria_live_ops.sql`
- Endpoint API Server (ESM-safe, JWT-verified): `api/live-ops.ts`
- Helper & aturan visibilitas katalog: `src/lib/liveOpsConfig.ts`
- Unit test Live-Ops: `src/lib/liveOpsConfig.test.ts`
- UI Maintenance, Banner & Modal Admin (`?admin=1`): `src/components/LiveOpsAdminModal.tsx`
- Integrasi di aplikasi: `src/App.tsx`
