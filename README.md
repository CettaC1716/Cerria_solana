# Cerria : Social Games

**A 3D social city on NEAR where you explore, dress up, work a cafe shift, fish the shoreline, own property, visit friends, and trade limited-edition Atelier Drops — with real on-chain ownership.**

- **Live App (NEAR Testnet)**: [https://cerria-social-games.vercel.app](https://cerria-social-games.vercel.app)
- **RESPITE Token Contract (NEP-141 / NEP-148)**: [`respite.cerria-social.testnet`](https://testnet.nearblocks.io/address/respite.cerria-social.testnet)
- **Assets Contract (NEP-171 Deeds & NEP-245 Atelier Drops + NEP-297 Events)**: [`assets.cerria-social.testnet`](https://testnet.nearblocks.io/address/assets.cerria-social.testnet)
- **Master Account**: [`cerria-social.testnet`](https://testnet.nearblocks.io/address/cerria-social.testnet) · **Treasury**: [`treasury.cerria-social.testnet`](https://testnet.nearblocks.io/address/treasury.cerria-social.testnet)

---

## Economy & Three Currencies

- **CerBucks** (Off-chain) — earned through gameplay: Glasshouse Cafe shifts, shoreline fishing, daily missions, and Warzone arena drops.
- **CerCoins** (Off-chain) — exchanged from CerBucks to purchase everyday wardrobe outfits, cafe food, and non-NFT items (1 per account).
- **RESPITE** (On-chain NEP-141, `1 NEAR = 100 RESPITE`) — swaps 1:1 via NEAR on `respite.cerria-social.testnet`. Used for premium catalog items, Private Residence Deeds (NEP-171), and limited-time **Atelier Drops** (NEP-245).
  - **Storefront Catalog (`store_item`)**: **Soulbound** on-chain (1 per account, verifiable ownership, non-transferable).
  - **Atelier Drops (`atelier_drop`)**: 7-day open-edition limited drops — multi-quantity and freely tradable/resellable on-chain.
  - **Property Deeds (`deed`)**: NEP-171 residential deeds, transferable on-chain.

---

## Architecture & Standards

- **Smart Contracts (`contracts/`)**: Rust (`near-sdk 5.x`) implementing NEP-141/148 (`cerria-respite`) and NEP-171/177 + NEP-245 + NEP-297 (`cerria-assets`) with soulbound enforcement on transfer entrypoints.
- **Backend Authentication (`api/near-auth.ts`)**: Full **NEP-413** `signMessage` flow (server-issued 32-byte anti-replay nonce challenge, Borsh payload SHA-256 verification, Ed25519 signature check, and on-chain `view_access_key` `FullAccess` verification).
- **Database (`supabase/`)**: Supabase Postgres (`cerria_*` schema with strict Row-Level Security) + Supabase Realtime multiplayer presence with single-active-session takeover deduplication.
- **Frontend (`src/`)**: React + Three.js + Vite 8 + Tailwind CSS, deployed on Vercel with `Content-Security-Policy`, `Strict-Transport-Security`, and `X-Frame-Options: DENY`.

---

## Local Development

```bash
npm install
npm run dev
```

### Verification Commands

```bash
npm run lint    # TypeScript type-check (tsc --noEmit)
npm test        # Unit test suite (tsx --test)
npm run build   # Production Vite bundle
```

### Smart Contract Tests

```bash
cd contracts/cerria-assets && cargo test
cd contracts/cerria-respite && cargo test
```
