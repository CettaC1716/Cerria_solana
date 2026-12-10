import { Component, useMemo, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets';
import '@solana/wallet-adapter-react-ui/styles.css';
import { SafePrivyProvider } from './lib/privyAuthBridge';
import { SOLANA_CONFIG } from './lib/solanaConfig';
import App from './App.tsx';
import './index.css';

const STALE_CHUNK_RELOAD_KEY = 'cerria_stale_chunk_reload_ts';
const STALE_CHUNK_RELOAD_COOLDOWN_MS = 15_000;

function isStaleChunkError(error: unknown): boolean {
  const msg =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : String((error as { message?: unknown })?.message ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /ChunkLoadError/i.test(msg)
  );
}

function tryAutoReloadForStaleChunk(): boolean {
  try {
    const now = Date.now();
    const lastTs = Number(window.sessionStorage.getItem(STALE_CHUNK_RELOAD_KEY) || '0');
    if (Number.isFinite(lastTs) && now - lastTs < STALE_CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(STALE_CHUNK_RELOAD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    tryAutoReloadForStaleChunk();
  });
}

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string; isStaleChunk: boolean }
> {
  state = { hasError: false, message: '', isStaleChunk: false };

  static getDerivedStateFromError(error: Error) {
    const stale = isStaleChunkError(error);
    return {
      hasError: true,
      isStaleChunk: stale,
      message: stale
        ? 'A new update for Cerria was just deployed. Reloading to load the latest version...'
        : error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Cerria RootErrorBoundary]', error, info.componentStack);
    if (isStaleChunkError(error)) {
      tryAutoReloadForStaleChunk();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#0f111a] text-white p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#181b2a] border border-white/15 p-6 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-white">
              {this.state.isStaleChunk ? 'Update Available' : 'Something went wrong'}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed break-words font-mono bg-black/30 rounded-xl p-3 border border-white/10">
              {this.state.message}
            </p>
            <div className="flex gap-2">
              {!this.state.isStaleChunk && (
                <button
                  type="button"
                  onClick={() => this.setState({ hasError: false, message: '', isStaleChunk: false })}
                  className="flex-1 h-9 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                >
                  Try Recover
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 h-9 rounded-xl bg-[#6e5dff] hover:bg-[#7d6eff] text-xs font-bold cursor-pointer"
              >
                Reload Game
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const PRIVY_APP_ID =
  (import.meta.env.VITE_PRIVY_APP_ID as string | undefined)?.trim() || '';

function RootApp() {
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    [],
  );

  return (
    <RootErrorBoundary>
      <ConnectionProvider endpoint={SOLANA_CONFIG.rpcUrl}>
        <WalletProvider wallets={wallets} autoConnect={false}>
          <WalletModalProvider>
            <SafePrivyProvider appId={PRIVY_APP_ID}>
              <App />
            </SafePrivyProvider>
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </RootErrorBoundary>
  );
}

createRoot(document.getElementById('root')!).render(<RootApp />);
