import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import coingeckoHandler from './api/coingecko.ts';
import solanaActionHandler from './api/actions/[kind].ts';
import { handleFishAttestRequest } from './api/fish-attest.ts';
import liveOpsHandler from './api/live-ops.ts';
import { handleNpcAgentRequest } from './api/npc-agent.ts';
import { handleNpcChatRequest } from './api/npc-chat.ts';
import { handleNpcTradeRequest } from './api/npc-trade.ts';
import { createRemoteAssetsProxyMiddleware } from './api/_remote-assets-proxy.ts';
import { handleCityFeedActionRequest, handleCityFeedGetRequest } from './api/city-feed.ts';
import { handleShopRentQuoteRequest } from './api/shop-rent-quote.ts';
import solanaHandler from './api/solana.ts';
import { handleWardrobePurchaseRequest } from './api/wardrobe-purchase.ts';
import { isValidPrivyAppId } from './src/lib/privyAuthConfig.ts';

const SERVER_ENV_KEYS = [
  'GEMINI_API_KEY',
  'APP_URL',
  'REMOTE_ASSETS_BASE_URL',
  'COINGECKO_API_KEY',
  'COINGECKO_API_TIER',
  'JUPITER_API_KEY',
  'SOLANA_CLUSTER',
  'SOLANA_RPC_URL',
  'SOLANA_DEVNET_RPC_URL',
  'SOLANA_RPC_FALLBACK_URLS',
  'SOLANA_TREASURY_WALLET',
  'SOLANA_ATTESTER_PRIVATE_KEY',
  'KAI_SOLANA_PRIVATE_KEY',
  'KAI_SOLANA_PUBLIC_KEY',
  'DEVNET_FAUCET_PRIVATE_KEY',
  'VITE_SOLANA_CLUSTER',
  'VITE_SOLANA_RPC_URL',
  'VITE_SOLANA_TREASURY_WALLET',
  'WARDROBE_SIGNING_SECRET',
  'SESSION_SIGNING_SECRET',
  'SUPER_ADMIN_WALLET',
  'SUPER_ADMIN_API_KEY',
  'LIVE_OPS_ADMIN_EMAILS',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
] as const;

const SERVER_ENV_PREFIX_RE = /^(SOLANA_|COINGECKO_|JUPITER_|SUPABASE_|LIVE_OPS_)/;

function propagateServerEnv(env: Record<string, string>): void {
  const keySet = new Set<string>(SERVER_ENV_KEYS);
  for (const key of Object.keys(env)) {
    if (keySet.has(key) || SERVER_ENV_PREFIX_RE.test(key)) {
      if (env[key] && !process.env[key]) {
        process.env[key] = env[key];
      }
    }
  }
}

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
    '@stripe/stripe-js': 'export async function loadStripe() { return null; }',
  };

  if (options.stubInactivePrivyInDev) {
    stubs['@privy-io/react-auth'] = [
      'export function PrivyProvider({ children }) { return children ?? null; }',
      'export function usePrivy() {',
      '  return { ready: false, authenticated: false, user: null, logout: async () => {}, linkPasskey: async () => {} };',
      '}',
      'export function useMfaEnrollment() {',
      '  return { showMfaEnrollmentModal: () => {} };',
      '}',
      'export function useLoginWithOAuth() {',
      '  return { initOAuth: async () => {}, loading: false, state: { status: "initial" } };',
      '}',
    ].join('\n');

    stubs['@privy-io/react-auth/solana'] = [
      'export function toSolanaWalletConnectors() { return {}; }',
      'export function defaultSolanaRpcsPlugin() { return {}; }',
      'export function useWallets() { return { wallets: [], ready: false }; }',
      'export function useStandardWallets() { return { wallets: [], ready: false }; }',
      'export function useCreateWallet() {',
      '  return { createWallet: async () => { throw new Error("Privy Solana wallet is not configured."); } };',
      '}',
      'export function useSignMessage() {',
      '  return { signMessage: async () => { throw new Error("Privy Solana wallet is not configured."); } };',
      '}',
      'export function useSignTransaction() {',
      '  return { signTransaction: async () => { throw new Error("Privy Solana wallet is not configured."); } };',
      '}',
      'export function useSignAndSendTransaction() {',
      '  return { signAndSendTransaction: async () => { throw new Error("Privy Solana wallet is not configured."); } };',
      '}',
      'export function useExportWallet() { return { exportWallet: async () => {} }; }',
      'export function useFundWallet() { return { fundWallet: async () => {} }; }',
      'export function useImportWallet() {',
      '  return { importWallet: async () => { throw new Error("Privy Solana wallet is not configured."); } };',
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

function crossFetchSafeGlobalDefinePlugin(): Plugin {
  const patchCrossFetchCode = (code: string): string | null => {
    if (!code.includes('this.fetch') || !code.includes('DOMException')) {
      return null;
    }
    let next = code.replace(
      /this\.fetch\s*=\s*(?:false|!1)\s*[,;]\s*this\.DOMException\s*=\s*([A-Za-z0-9_$]+)\.DOMException/g,
      (_m, globalVar: string) =>
        `Object.defineProperty(this,'fetch',{value:false,writable:true,configurable:true}),Object.defineProperty(this,'DOMException',{value:${globalVar}.DOMException,writable:true,configurable:true})`,
    );
    if (next === code) {
      next = code.replace(
        /this\.fetch\s*=\s*(?:false|!1)/g,
        `Object.defineProperty(this,'fetch',{value:false,writable:true,configurable:true})`,
      );
    }
    return next !== code ? next : null;
  };

  return {
    name: 'cross-fetch-safe-global-define',
    enforce: 'pre',
    transform(code, id) {
      if (
        !id.includes('cross-fetch') &&
        !id.includes('@walletconnect') &&
        !id.includes('@trezor')
      ) {
        return null;
      }
      const patched = patchCrossFetchCode(code);
      return patched ? { code: patched, map: null } : null;
    },
  };
}

function walletStandardSafeRegistryPlugin(): Plugin {
  return {
    name: 'wallet-standard-safe-registry',
    enforce: 'pre',
    transform(code, id) {
      if (id.includes('@solana/wallet-standard-wallet-adapter-react')) {
        if (!code.includes('DEPRECATED_getWallets')) {
          return null;
        }
        return {
          code: code.replace(/\bDEPRECATED_getWallets\b/g, 'getWallets'),
          map: null,
        };
      }
      if (id.includes('@wallet-standard/app')) {
        if (!code.includes('window.navigator.wallets is not an array')) {
          return null;
        }
        const patched = code.replace(
          /console\.error\(\s*['"]window\.navigator\.wallets is not an array['"]\s*\)\s*;?/g,
          '',
        );
        return patched !== code ? { code: patched, map: null } : null;
      }
      return null;
    },
  };
}

function cerriaApiDevPlugin(): Plugin {
  return {
    name: 'cerria-api-dev',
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

      server.middlewares.use('/api/coingecko', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'OPTIONS') {
          next();
          return;
        }
        void Promise.resolve(coingeckoHandler(req, res)).catch((err) => {
          if (res.writableEnded) return;
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : 'CoinGecko middleware error',
            }),
          );
        });
      });

      server.middlewares.use('/api/solana', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'OPTIONS') {
          next();
          return;
        }
        void Promise.resolve(solanaHandler(req, res)).catch((err) => {
          if (res.writableEnded) return;
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : 'Solana API middleware error',
            }),
          );
        });
      });

      server.middlewares.use('/api/actions', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'OPTIONS') {
          next();
          return;
        }
        const parsedUrl = new URL(req.url || '/', 'http://localhost');
        const kind = parsedUrl.pathname.split('/').filter(Boolean)[0] || '';
        const reqWithQuery = req as typeof req & { query?: Record<string, string> };
        reqWithQuery.query = { ...(reqWithQuery.query || {}), kind };
        void Promise.resolve(solanaActionHandler(req, res)).catch((err) => {
          if (res.writableEnded) return;
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Solana Actions middleware error',
            }),
          );
        });
      });

      server.middlewares.use('/api/live-ops', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'OPTIONS') {
          next();
          return;
        }

        const invokeLiveOps = (parsedBody?: unknown) => {
          const parsedUrl = new URL(req.url || '/', 'http://localhost');
          const query: Record<string, string> = {};
          parsedUrl.searchParams.forEach((value, key) => {
            query[key] = value;
          });

          const vercelReq = {
            method: req.method,
            headers: req.headers,
            url: req.url,
            query,
            body: parsedBody,
          };

          const vercelRes = {
            setHeader(name: string, value: string) {
              if (!res.writableEnded) {
                res.setHeader(name, value);
              }
            },
            status(code: number) {
              return {
                json(data: unknown) {
                  if (res.writableEnded) return;
                  res.statusCode = code;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify(data));
                },
                end() {
                  if (res.writableEnded) return;
                  res.statusCode = code;
                  res.end();
                },
              };
            },
          };

          void Promise.resolve(liveOpsHandler(vercelReq, vercelRes)).catch((err) => {
            if (res.writableEnded) return;
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: false,
                error: err instanceof Error ? err.message : 'Live-Ops middleware error',
              }),
            );
          });
        };

        if (req.method !== 'POST') {
          invokeLiveOps();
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
        req.on('end', () => {
          if (res.writableEnded) return;
          try {
            const parsed = rawBody ? JSON.parse(rawBody) : {};
            invokeLiveOps(parsed);
          } catch (err) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: false,
                error: err instanceof Error ? err.message : 'Invalid JSON body',
              }),
            );
          }
        });
      });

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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  propagateServerEnv(env);
  const hasValidPrivyAppId = isValidPrivyAppId(
    env.VITE_PRIVY_APP_ID || process.env.VITE_PRIVY_APP_ID,
  );
  const stubInactivePrivyInDev = !hasValidPrivyAppId;

  return {
    plugins: [
      privyUnusedOptionalPeerStubPlugin({ stubInactivePrivyInDev }),
      crossFetchSafeGlobalDefinePlugin(),
      walletStandardSafeRegistryPlugin(),
      react(),
      tailwindcss(),
      remoteAssetsSameOriginProxyPlugin(),
      cerriaApiDevPlugin(),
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
        plugins: [
          privyUnusedOptionalPeerStubPlugin({ stubInactivePrivyInDev }),
          crossFetchSafeGlobalDefinePlugin(),
          walletStandardSafeRegistryPlugin(),
        ],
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
        '@solana/kit',
        '@solana/wallet-adapter-react',
        '@solana/wallet-adapter-react-ui',
        '@solana/wallet-adapter-wallets',
        '@solana-program/system',
        '@solana-program/token',
        '@solana-program/memo',
        'bs58',
        ...(hasValidPrivyAppId
          ? ['@privy-io/react-auth', '@privy-io/react-auth/solana']
          : []),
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
                id.includes('/@solana/') ||
                id.includes('/@solana-program/') ||
                id.includes('/viem/') ||
                id.includes('/@noble/') ||
                id.includes('/bs58/')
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
              if (id.includes('/lucide-react/')) {
                return 'vendor-ui';
              }
              return undefined;
            }
            if (id.includes('cerriaShadersAndAssets')) {
              return 'game-shaders-assets';
            }
            if (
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
