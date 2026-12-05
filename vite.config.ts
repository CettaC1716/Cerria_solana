import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { handleFishAttestRequest } from './api/fish-attest.ts';
import { handleNpcAgentRequest } from './api/npc-agent.ts';
import { handleNpcChatRequest } from './api/npc-chat.ts';
import { handleNpcTradeRequest } from './api/npc-trade.ts';
import { createRemoteAssetsProxyMiddleware } from './api/remote-assets-proxy.ts';
import { handleCityFeedActionRequest, handleCityFeedGetRequest } from './api/city-feed.ts';
import { handleShopRentQuoteRequest } from './api/shop-rent-quote.ts';
import { handleWardrobePurchaseRequest } from './api/wardrobe-purchase.ts';
import { isValidPrivyAppId } from './src/lib/privyAuthConfig.ts';

function remoteAssetsSameOriginProxyPlugin(): Plugin {
  const middleware = createRemoteAssetsProxyMiddleware({ stripPrefix: true });
  return {
    name: 'remote-assets-same-origin-proxy',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

function privyUnusedOptionalPeerStubPlugin(options: { stubInactivePrivyInDev: boolean }): Plugin {
  const stubs: Record<string, string> = {
    '@solana-program/system': [
      'export const SYSTEM_PROGRAM_ADDRESS = "11111111111111111111111111111111";',
      'export function getTransferSolInstruction() { return {}; }',
    ].join('\n'),
    '@solana-program/token': [
      'export const TOKEN_PROGRAM_ADDRESS = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";',
      'export async function findAssociatedTokenPda() { return [""]; }',
      'export function getCreateAssociatedTokenIdempotentInstruction() { return {}; }',
      'export function getTransferInstruction() { return {}; }',
      'export function getApproveInstruction() { return {}; }',
      'export async function fetchMaybeToken() { return { exists: false }; }',
    ].join('\n'),
    '@solana-program/memo': [
      'export const MEMO_PROGRAM_ADDRESS = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";',
      'export function getAddMemoInstruction() { return {}; }',
    ].join('\n'),
    '@solana/kit': [
      'const noop = () => ({});',
      'export const address = (v) => v;',
      'export const appendTransactionMessageInstruction = noop;',
      'export const appendTransactionMessageInstructions = noop;',
      'export const blockhash = (v) => v;',
      'export const compileTransaction = noop;',
      'export const createSolanaRpc = noop;',
      'export const createSolanaRpcSubscriptions = noop;',
      'export const createTransactionMessage = noop;',
      'export const decompileTransactionMessage = noop;',
      'export const fetchAddressesForLookupTables = async () => ({});',
      'export const getAddressEncoder = () => ({ encode: () => new Uint8Array() });',
      'export const getBase58Decoder = () => ({ decode: () => "" });',
      'export const getBase64Decoder = () => ({ decode: () => "" });',
      'export const getCompiledTransactionMessageDecoder = () => ({ decode: () => ({}) });',
      'export const getProgramDerivedAddress = async () => ["", 0];',
      'export const getTransactionDecoder = () => ({ decode: () => ({}) });',
      'export const getTransactionEncoder = () => ({ encode: () => new Uint8Array() });',
      'export const getU64Encoder = () => ({ encode: () => new Uint8Array() });',
      'export const getUtf8Encoder = () => ({ encode: () => new Uint8Array() });',
      'export const isAddress = () => false;',
      'export const isSome = (v) => Boolean(v && v.__option === "Some");',
      'export const pipe = (v, ...fns) => fns.reduce((acc, fn) => fn(acc), v);',
      'export const setTransactionMessageFeePayer = noop;',
      'export const setTransactionMessageFeePayerSigner = noop;',
      'export const setTransactionMessageLifetimeUsingBlockhash = noop;',
    ].join('\n'),
    '@stripe/stripe-js': 'export async function loadStripe() { return null; }',
  };

  if (options.stubInactivePrivyInDev) {
    stubs['@privy-io/react-auth'] = [
      'export function PrivyProvider({ children }) { return children ?? null; }',
      'export function usePrivy() {',
      '  return { ready: false, authenticated: false, user: null, logout: async () => {} };',
      '}',
      'export function useLoginWithOAuth() {',
      '  return { initOAuth: async () => {}, loading: false, state: { status: "initial" } };',
      '}',
    ].join('\n');
  }

  return {
    name: 'privy-unused-optional-peer-stub',
    enforce: 'pre',
    resolveId(id) {
      if (id in stubs) {
        return `\0virtual:${id}`;
      }
      return null;
    },
    load(id) {
      if (id.startsWith('\0virtual:')) {
        const key = id.slice('\0virtual:'.length);
        return stubs[key] || null;
      }
      return null;
    },
  };
}

function nearSubAccountRelayerDevPlugin(): Plugin {
  return {
    name: 'near-subaccount-relayer-dev',
    configureServer(server) {
      const mountJsonPostRoute = (
        routePath: string,
        handlerFn: (
          body: Record<string, unknown>,
        ) => Promise<{ status: number; payload: unknown }>,
        label: string,
      ) => {
        server.middlewares.use(routePath, (req, res, next) => {
          if (req.method !== 'POST') {
            next();
            return;
          }
          let rawBody = '';
          req.on('error', () => {
            if (!res.writableEnded) {
              res.statusCode = 400;
              res.end();
            }
          });
          req.on('data', (chunk) => {
            rawBody += String(chunk);
          });
          req.on('end', async () => {
            if (res.writableEnded) return;
            try {
              const parsed = rawBody ? JSON.parse(rawBody) : {};
              const out = await handlerFn(parsed);
              if (res.writableEnded) return;
              res.statusCode = out.status;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(out.payload));
            } catch (err) {
              if (res.writableEnded) return;
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  ok: false,
                  error: err instanceof Error ? err.message : `${label} middleware error`,
                }),
              );
            }
          });
        });
      };


      mountJsonPostRoute(
        '/api/npc-agent',
        (body) => handleNpcAgentRequest(body as Parameters<typeof handleNpcAgentRequest>[0]),
        'NPC agent',
      );
      mountJsonPostRoute(
        '/api/npc-chat',
        (body) =>
          handleNpcChatRequest(body as Parameters<typeof handleNpcChatRequest>[0]),
        'NPC chat',
      );
      mountJsonPostRoute('/api/fish-attest', handleFishAttestRequest, 'Fish attest');
      mountJsonPostRoute('/api/npc-trade', handleNpcTradeRequest, 'NPC trade');
      mountJsonPostRoute('/api/wardrobe-purchase', handleWardrobePurchaseRequest, 'Wardrobe purchase');
      server.middlewares.use('/api/shop-rent-quote', (req, res, next) => {
        if (req.method === 'GET') {
          void handleShopRentQuoteRequest({ action: 'get_config' })
            .then((out) => {
              if (res.writableEnded) return;
              res.statusCode = out.status;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(out.payload));
            })
            .catch((err) => {
              if (res.writableEnded) return;
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  ok: false,
                  error: err instanceof Error ? err.message : 'Shop rent quote middleware error',
                }),
              );
            });
          return;
        }
        next();
      });
      mountJsonPostRoute('/api/shop-rent-quote', handleShopRentQuoteRequest, 'Shop rent quote');
      server.middlewares.use('/api/city-feed', (req, res, next) => {
        if (req.method === 'GET') {
          void handleCityFeedGetRequest()
            .then((out) => {
              if (res.writableEnded) return;
              res.statusCode = out.status;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(out.payload));
            })
            .catch((err) => {
              if (res.writableEnded) return;
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  ok: false,
                  error: err instanceof Error ? err.message : 'City Feed middleware error',
                }),
              );
            });
          return;
        }
        next();
      });
      mountJsonPostRoute('/api/city-feed', handleCityFeedActionRequest, 'City Feed');
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
  }
  const hasValidPrivyAppId = isValidPrivyAppId(
    env.VITE_PRIVY_APP_ID || process.env.VITE_PRIVY_APP_ID,
  );
  const stubInactivePrivyInDev = command === 'serve' && !hasValidPrivyAppId;

  return {
    plugins: [
      privyUnusedOptionalPeerStubPlugin({ stubInactivePrivyInDev }),
      react(),
      tailwindcss(),
      remoteAssetsSameOriginProxyPlugin(),
      nearSubAccountRelayerDevPlugin(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      noDiscovery: true,
      holdUntilCrawlEnd: false,
      rolldownOptions: {
        plugins: [privyUnusedOptionalPeerStubPlugin({ stubInactivePrivyInDev })],
      },
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'three',
        'three/addons/geometries/RoundedBoxGeometry.js',
        'three/addons/loaders/DRACOLoader.js',
        'three/addons/loaders/FBXLoader.js',
        'three/addons/loaders/GLTFLoader.js',
        'three/addons/loaders/KTX2Loader.js',
        'three/addons/utils/BufferGeometryUtils.js',
        'three/addons/utils/SkeletonUtils.js',
        '@supabase/supabase-js',
        '@hot-labs/near-connect',
        ...(hasValidPrivyAppId ? ['@privy-io/react-auth'] : []),
      ],
    },
    build: {
      chunkSizeWarningLimit: 1800,
      rolldownOptions: {
        output: {
          chunkFileNames: 'assets/chunk-[hash].js',
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('/three/')) return 'vendor-three';
              if (id.includes('/@supabase/')) return 'vendor-supabase';
              if (
                id.includes('/@privy-io/') ||
                id.includes('/@hot-labs/') ||
                id.includes('/viem/') ||
                id.includes('/@noble/') ||
                id.includes('/bs58/') ||
                id.includes('/borsh/')
              ) {
                return 'vendor-web3';
              }
              if (
                id.includes('/react/') ||
                id.includes('/react-dom/') ||
                id.includes('/scheduler/')
              ) {
                return 'vendor-react';
              }
              if (id.includes('/lucide-react/') || id.includes('/motion/')) {
                return 'vendor-ui';
              }
              return undefined;
            }
            if (id.includes('cerriaShadersAndAssets')) {
              return 'game-shaders-assets';
            }
            if (
              id.includes('cerriaAmusementParkBuilder') ||
              id.includes('cerriaBeachClubBuilder') ||
              id.includes('cerriaCentralParkBuilder') ||
              id.includes('cerriaUrbanScooterBuilder') ||
              id.includes('cerriaLShapedCafeAssets')
            ) {
              return 'game-world-builders';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
