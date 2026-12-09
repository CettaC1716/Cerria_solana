import React, { useEffect, useRef, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  SOLANA_KNOWN_MINTS,
  formatShortSolanaAddress,
  getActiveSolanaWalletRecord,
  isValidSolanaAddress,
} from '../lib/solanaClient';
import type { SolanaWalletSource } from '../lib/solanaTypes';

export const CERRIA_JUPITER_REFERRAL_ACCOUNT =
  'AVodcdR1E2BAcoUaj4kWH8HhPoECHU9bgqyv6ajFhPoW';
export const CERRIA_JUPITER_REFERRAL_FEE_BPS = 50;

const JUPITER_PLUGIN_SCRIPT_ID = 'cerria-jupiter-plugin-v1';
const JUPITER_PLUGIN_SCRIPT_URL = 'https://plugin.jup.ag/plugin-v1.js';
const JUPITER_CONTAINER_ID = 'cerria-jupiter-integrated-widget';

interface WindowJupiterApi {
  init: (props: Record<string, unknown>) => void | Promise<void>;
  close?: () => void;
  resume?: () => void;
  syncProps?: (props: Record<string, unknown>) => void;
}

declare global {
  interface Window {
    Jupiter?: WindowJupiterApi;
  }
}

export interface JupiterIntegratedWidgetProps {
  outputMint: string;
  inputMint?: string;
  symbol?: string;
  walletConnected?: boolean;
  walletAddress?: string;
  walletSource?: SolanaWalletSource | null;
  onRequestConnectWallet: () => void;
  onSwapSuccess?: (txid: string, symbol: string) => void;
}

function loadJupiterPluginScript(): Promise<WindowJupiterApi> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Browser environment required for Jupiter Plugin.'));
  }

  // Ensure no third-party code inside plugin fails on missing process global
  const g = globalThis as unknown as { process?: { env?: Record<string, string> } };
  if (!g.process) {
    g.process = { env: { NODE_ENV: 'production' } };
  } else if (!g.process.env) {
    g.process.env = { NODE_ENV: 'production' };
  }

  if (window.Jupiter && typeof window.Jupiter.init === 'function') {
    return Promise.resolve(window.Jupiter);
  }

  return new Promise((resolve, reject) => {
    const waitForGlobal = () => {
      const startedAt = Date.now();
      const poll = () => {
        if (window.Jupiter && typeof window.Jupiter.init === 'function') {
          resolve(window.Jupiter);
          return;
        }
        if (Date.now() - startedAt > 10_000) {
          reject(new Error('Jupiter Plugin initialized slowly. Please click Retry.'));
          return;
        }
        window.setTimeout(poll, 80);
      };
      poll();
    };

    const existing = document.getElementById(JUPITER_PLUGIN_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === '1') {
        waitForGlobal();
        return;
      }
      existing.addEventListener('load', waitForGlobal, { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load https://plugin.jup.ag/plugin-v1.js')),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.id = JUPITER_PLUGIN_SCRIPT_ID;
    script.src = JUPITER_PLUGIN_SCRIPT_URL;
    script.async = true;
    script.setAttribute('data-preload', '');
    script.onload = () => {
      script.dataset.loaded = '1';
      waitForGlobal();
    };
    script.onerror = () =>
      reject(new Error('Unable to load Jupiter Plugin from plugin.jup.ag.'));
    document.head.appendChild(script);
  });
}

export const JupiterIntegratedWidget: React.FC<JupiterIntegratedWidgetProps> = ({
  outputMint,
  inputMint = SOLANA_KNOWN_MINTS.USDC_MAINNET,
  symbol = 'TOKEN',
  walletConnected = false,
  walletAddress = '',
  walletSource = null,
  onRequestConnectWallet,
  onSwapSuccess,
}) => {
  const walletContext = useWallet();
  const initializedRef = useRef(false);
  const autoSyncAttemptedRef = useRef(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const onRequestConnectRef = useRef(onRequestConnectWallet);
  onRequestConnectRef.current = onRequestConnectWallet;
  const onSwapSuccessRef = useRef(onSwapSuccess);
  onSwapSuccessRef.current = onSwapSuccess;
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;

  const resolvedInputMint =
    inputMint === outputMint
      ? outputMint === SOLANA_KNOWN_MINTS.USDC_MAINNET
        ? SOLANA_KNOWN_MINTS.WSOL
        : SOLANA_KNOWN_MINTS.USDC_MAINNET
      : inputMint;

  const activeRecord = getActiveSolanaWalletRecord();
  const isReadOnlyWallet =
    walletConnected &&
    (walletSource === 'read_only' || activeRecord?.providerKind === 'read_only');
  const isEmbeddedWallet =
    walletConnected &&
    (walletSource === 'privy_embedded' || activeRecord?.providerKind === 'privy_embedded');
  const hasExternalAppWallet =
    walletConnected &&
    isValidSolanaAddress(walletAddress) &&
    !isReadOnlyWallet &&
    !isEmbeddedWallet;

  // Attempt silent adapter sync when user already connected Phantom/Solflare in Cerria
  useEffect(() => {
    if (!hasExternalAppWallet || walletContext.connected || autoSyncAttemptedRef.current) return;
    const targetKind = activeRecord?.providerKind || '';
    const matching = walletContext.wallets.find((w) => {
      const n = w.adapter.name.toLowerCase();
      if (targetKind === 'phantom') return n.includes('phantom');
      if (targetKind === 'solflare') return n.includes('solflare');
      if (targetKind === 'backpack') return n.includes('backpack');
      return w.readyState === 'Installed';
    });
    if (!matching || (matching.readyState !== 'Installed' && matching.readyState !== 'Loadable')) {
      return;
    }
    autoSyncAttemptedRef.current = true;
    try {
      walletContext.select(matching.adapter.name);
      // Only auto-connect silently if provider already permits trusted connect without disruptive popup
      const win = window as unknown as {
        phantom?: { solana?: { isConnected?: boolean; connect?: (opts?: { onlyIfTrusted?: boolean }) => Promise<unknown> } };
        solana?: { isPhantom?: boolean; isConnected?: boolean; connect?: (opts?: { onlyIfTrusted?: boolean }) => Promise<unknown> };
      };
      const phantomProvider = win.phantom?.solana || (win.solana?.isPhantom ? win.solana : null);
      if (targetKind === 'phantom' && phantomProvider?.connect) {
        void phantomProvider
          .connect({ onlyIfTrusted: true })
          .then(() => matching.adapter.connect().catch(() => undefined))
          .catch(() => undefined);
      } else if (matching.adapter.connected) {
        void matching.adapter.connect().catch(() => undefined);
      }
    } catch {
      // Ignore silent auto-sync failure; user can still click Connect / Sync
    }
  }, [hasExternalAppWallet, walletContext, activeRecord?.providerKind]);

  useEffect(() => {
    let cancelled = false;

    const mountPlugin = async () => {
      setStatus('loading');
      setErrorMsg(null);
      try {
        const jup = await loadJupiterPluginScript();
        if (cancelled) return;

        const targetEl = document.getElementById(JUPITER_CONTAINER_ID);
        if (!targetEl) {
          throw new Error('Jupiter widget mount container not found.');
        }

        const usePassthrough = Boolean(walletContext.connected && walletContext.publicKey);

        await jup.init({
          displayMode: 'integrated',
          integratedTargetId: JUPITER_CONTAINER_ID,
          defaultExplorer: 'Solscan',
          autoConnect: true,
          enableWalletPassthrough: usePassthrough,
          ...(usePassthrough
            ? {
                passthroughWalletContextState: walletContext,
                onRequestConnectWallet: () => onRequestConnectRef.current(),
              }
            : {}),
          formProps: {
            swapMode: 'ExactInOrOut',
            initialInputMint: resolvedInputMint,
            initialOutputMint: outputMint,
            referralAccount: CERRIA_JUPITER_REFERRAL_ACCOUNT,
            referralFee: CERRIA_JUPITER_REFERRAL_FEE_BPS,
          },
          branding: {
            name: 'Cerria × Jupiter',
          },
          containerStyles: {
            width: '100%',
            minHeight: '360px',
          },
          onSuccess: (payload: { txid?: string }) => {
            if (payload?.txid) {
              onSwapSuccessRef.current?.(payload.txid, symbolRef.current);
            }
          },
        });

        if (!cancelled) {
          initializedRef.current = true;
          setStatus('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load Jupiter Official Swap.',
          );
        }
      }
    };

    void mountPlugin();

    return () => {
      cancelled = true;
      if (initializedRef.current && window.Jupiter?.close) {
        try {
          window.Jupiter.close();
        } catch {
          // Ignore close errors during unmount
        }
        initializedRef.current = false;
      }
    };
  }, [outputMint, resolvedInputMint, retryNonce]);

  useEffect(() => {
    if (!initializedRef.current || !window.Jupiter?.syncProps) return;
    if (!walletContext.connected || !walletContext.publicKey) return;
    try {
      window.Jupiter.syncProps({
        enableWalletPassthrough: true,
        passthroughWalletContextState: walletContext,
      });
    } catch {
      // Ignore syncProps errors before widget mounts
    }
  }, [walletContext]);

  // Remove the duplicate top-right "Connect Wallet" button inside Jupiter's header
  // so only the primary bottom "Connect Wallet" CTA remains visible when disconnected.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return;
    const container = document.getElementById(JUPITER_CONTAINER_ID);
    if (!container) return;

    const observedRoots = new WeakSet<Node>();
    const childObservers: MutationObserver[] = [];

    const collectRoots = (root: ParentNode, acc: ParentNode[]) => {
      acc.push(root);
      const elements = root.querySelectorAll('*');
      elements.forEach((el) => {
        if (el.shadowRoot) {
          collectRoots(el.shadowRoot, acc);
        }
      });
    };

    const syncButtons = () => {
      const roots: ParentNode[] = [];
      collectRoots(container, roots);

      const allButtons: HTMLButtonElement[] = [];
      for (const root of roots) {
        if (!observedRoots.has(root)) {
          observedRoots.add(root);
          const obs = new MutationObserver(() => {
            syncButtons();
          });
          obs.observe(root, { childList: true, subtree: true, characterData: true });
          childObservers.push(obs);
        }
        root.querySelectorAll('button').forEach((btn) => {
          allButtons.push(btn);
        });
      }

      const connectButtons: HTMLButtonElement[] = [];
      for (const btn of allButtons) {
        const text = (btn.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (text === 'connect wallet') {
          connectButtons.push(btn);
        } else if (btn.dataset.cerriaDeduped === '1') {
          btn.style.removeProperty('display');
          delete btn.dataset.cerriaDeduped;
        }
      }

      if (connectButtons.length >= 2) {
        // Keep only the primary bottom form CTA button; hide earlier header Connect Wallet button(s)
        const primaryBtn = connectButtons[connectButtons.length - 1];
        for (const btn of connectButtons) {
          if (btn === primaryBtn) {
            if (btn.dataset.cerriaDeduped === '1') {
              btn.style.removeProperty('display');
              delete btn.dataset.cerriaDeduped;
            }
          } else {
            btn.style.setProperty('display', 'none', 'important');
            btn.dataset.cerriaDeduped = '1';
          }
        }
      }
    };

    syncButtons();
    const pollTimer = window.setInterval(syncButtons, 200);
    const stopPollTimer = window.setTimeout(() => {
      window.clearInterval(pollTimer);
    }, 10_000);

    return () => {
      window.clearInterval(pollTimer);
      window.clearTimeout(stopPollTimer);
      childObservers.forEach((obs) => obs.disconnect());
    };
  }, [outputMint, resolvedInputMint, retryNonce, status]);

  const showWalletSyncHint =
    isReadOnlyWallet &&
    isValidSolanaAddress(walletAddress) &&
    !(walletContext.connected && walletContext.publicKey);

  return (
    <div
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
      className="relative w-full shrink-0 rounded-xl bg-[#14162c] border border-indigo-300/15 overflow-hidden"
    >
      {showWalletSyncHint && (
        <div className="px-2.5 py-1.5 bg-indigo-400/[0.06] border-b border-indigo-300/12 flex items-center justify-between gap-2 text-[10px]">
          <span className="text-[#c7cbef] truncate">
            View-Only (<span className="font-mono text-amber-300">{formatShortSolanaAddress(walletAddress, 4, 4)}</span>) · Connect signer below to swap
          </span>
          <button
            type="button"
            onClick={() => onRequestConnectRef.current()}
            className="px-2 py-0.5 rounded bg-[#23264a] hover:bg-[#6e5dff] text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Switch
          </button>
        </div>
      )}

      <div className="relative w-full min-h-[360px]">
        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-[#9fa5cb] pointer-events-none z-10">
            <div className="w-5 h-5 rounded-full border-2 border-[#6e5dff]/35 border-t-[#8b7eff] animate-spin" />
            <span>Loading Jupiter Official Swap...</span>
          </div>
        )}
        {status === 'error' && (
          <div className="p-4 flex flex-col items-center justify-center gap-2.5 min-h-[360px] text-center">
            <div className="text-xs text-rose-300 max-w-xs">
              {errorMsg || 'Unable to load Jupiter Official Swap.'}
            </div>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-[#6e5dff]/25 hover:bg-[#6e5dff]/40 border border-[#8b7eff]/45 text-indigo-100 text-xs font-semibold cursor-pointer transition-colors"
            >
              Retry Jupiter Widget
            </button>
          </div>
        )}
        <div id={JUPITER_CONTAINER_ID} className="w-full min-h-[360px]" />
      </div>
    </div>
  );
};
