import React, { useEffect, useRef, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { SOLANA_KNOWN_MINTS } from '../lib/solanaConfig';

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
  onRequestConnectWallet,
  onSwapSuccess,
}) => {
  const walletContext = useWallet();
  const initializedRef = useRef(false);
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

        // Only enable passthrough when wallet-adapter context is actively connected;
        // otherwise let Jupiter's built-in Unified Wallet Kit auto-detect Phantom/Solflare/etc.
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
            minHeight: '355px',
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

  return (
    <div
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
      className="relative flex-1 w-full rounded-xl bg-[#0d1017] border border-white/12 overflow-hidden min-h-[355px]"
    >
      {status === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-white/65 pointer-events-none">
          <div className="w-5 h-5 rounded-full border-2 border-emerald-400/40 border-t-emerald-400 animate-spin" />
          <span>Loading Jupiter Official Swap...</span>
        </div>
      )}
      {status === 'error' && (
        <div className="p-4 flex flex-col items-center justify-center gap-2.5 min-h-[355px] text-center">
          <div className="text-xs text-rose-300 max-w-xs">
            {errorMsg || 'Unable to load Jupiter Official Swap.'}
          </div>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold cursor-pointer"
          >
            Retry Jupiter Widget
          </button>
        </div>
      )}
      <div id={JUPITER_CONTAINER_ID} className="w-full min-h-[355px]" />
    </div>
  );
};
