import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Eye, Wallet, X } from 'lucide-react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { SolanaBrandMark } from '../assets/solanaBrandAssets';
import { soundEngine } from '../game/audio';
import {
  SOLANA_CONFIG,
  connectExternalSolanaWallet,
  detectInstalledSolanaWallets,
  disconnectExternalSolanaWallet,
  formatShortSolanaAddress,
  getSolscanAccountUrl,
  isValidSolanaAddress,
  normalizeSolanaAddress,
  saveActiveSolanaWalletRecord,
  type ExternalSolanaWalletKind,
} from '../lib/solanaClient';
import type { SolanaCluster, SolanaWalletAuthMode, SolanaWalletSource } from '../lib/solanaTypes';

export interface SolanaWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentWalletAddress: string | null;
  currentWalletSource?: SolanaWalletSource | null;
  cluster?: SolanaCluster;
  onConnectWallet: (
    walletAddress: string,
    authMode: SolanaWalletAuthMode,
    source: SolanaWalletSource,
  ) => void;
  onDisconnectWallet?: () => void;
  onContinueWithGoogle?: () => void;
  googleLoading?: boolean;
}

export const SolanaWalletModal: React.FC<SolanaWalletModalProps> = ({
  isOpen,
  onClose,
  currentWalletAddress,
  currentWalletSource = null,
  cluster = SOLANA_CONFIG.cluster,
  onConnectWallet,
  onDisconnectWallet,
}) => {
  const [readOnlyInput, setReadOnlyInput] = useState<string>('');
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [connectingKind, setConnectingKind] = useState<ExternalSolanaWalletKind | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const {
    wallets: adapterWallets,
    select: selectAdapterWallet,
    disconnect: disconnectAdapter,
    publicKey: adapterPublicKey,
    connected: adapterConnected,
    wallet: selectedAdapterWallet,
  } = useWallet();
  const { setVisible: setOfficialWalletModalVisible } = useWalletModal();

  // Bridge successful connections made via the official Solana Wallet Adapter modal ("All Solana Wallets")
  React.useEffect(() => {
    if (!isOpen || !adapterConnected || !adapterPublicKey) return;
    const pubkeyStr = normalizeSolanaAddress(adapterPublicKey.toBase58());
    if (!isValidSolanaAddress(pubkeyStr)) return;
    if (pubkeyStr === normalizeSolanaAddress(currentWalletAddress)) return;
    const adapterName = selectedAdapterWallet?.adapter?.name || 'Solana Wallet';
    const lowerName = adapterName.toLowerCase();
    const providerKind: ExternalSolanaWalletKind = lowerName.includes('phantom')
      ? 'phantom'
      : lowerName.includes('solflare')
        ? 'solflare'
        : lowerName.includes('backpack')
          ? 'backpack'
          : 'solana';
    saveActiveSolanaWalletRecord({
      walletAddress: pubkeyStr,
      providerKind,
      providerName: adapterName,
    });
    onConnectWallet(pubkeyStr, 'solana_wallet', 'external_wallet_standard');
    setStatusBanner(null);
    setErrorMessage(null);
    onClose();
  }, [
    isOpen,
    adapterConnected,
    adapterPublicKey,
    selectedAdapterWallet,
    currentWalletAddress,
    onConnectWallet,
    onClose,
  ]);

  const getWalletIcon = (name: string): string | null => {
    const match = adapterWallets.find((w) =>
      w.adapter.name.toLowerCase().includes(name.toLowerCase()),
    );
    return match?.adapter.icon || null;
  };
  const [copiedAddress, setCopiedAddress] = useState<boolean>(false);

  const detectedWallets = useMemo(
    () => (isOpen ? detectInstalledSolanaWallets() : []),
    [isOpen],
  );

  if (!isOpen) return null;

  const cleanCurrentAddress = normalizeSolanaAddress(currentWalletAddress);
  const isReadOnly = Boolean(cleanCurrentAddress) && currentWalletSource === 'read_only';
  const isEmbedded = Boolean(cleanCurrentAddress) && currentWalletSource === 'privy_embedded';

  const handleConnectAdapterWallet = async (
    adapterEntry: (typeof adapterWallets)[number],
    fallbackKind?: ExternalSolanaWalletKind,
  ) => {
    const walletName = adapterEntry.adapter.name;
    soundEngine.playUiClick();
    setErrorMessage(null);
    setStatusBanner(`Connecting to ${walletName}...`);
    setIsConnecting(true);
    setConnectingKind(fallbackKind ?? 'solana');

    try {
      selectAdapterWallet(adapterEntry.adapter.name);
      if (!adapterEntry.adapter.connected) {
        await adapterEntry.adapter.connect();
      }
      const pk = adapterEntry.adapter.publicKey?.toBase58() || '';
      const cleanPk = normalizeSolanaAddress(pk);
      if (isValidSolanaAddress(cleanPk)) {
        const lower = walletName.toLowerCase();
        const kind: ExternalSolanaWalletKind =
          fallbackKind ??
          (lower.includes('phantom')
            ? 'phantom'
            : lower.includes('solflare')
              ? 'solflare'
              : lower.includes('backpack')
                ? 'backpack'
                : 'solana');
        saveActiveSolanaWalletRecord({
          walletAddress: cleanPk,
          providerKind: kind,
          providerName: walletName,
        });
        onConnectWallet(cleanPk, 'solana_wallet', 'external_wallet_standard');
        setStatusBanner(null);
        onClose();
        return;
      }
      if (fallbackKind) {
        const result = await connectExternalSolanaWallet(fallbackKind);
        onConnectWallet(result.walletAddress, 'solana_wallet', 'external_wallet_standard');
        setStatusBanner(null);
        onClose();
        return;
      }
      throw new Error(`Could not read a valid Solana address from ${walletName}.`);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err ?? '');
      const isUserRejected =
        (typeof err === 'object' &&
          err !== null &&
          'code' in err &&
          (err as { code?: unknown }).code === 4001) ||
        /user rejected|rejected the request|cancelled|canceled|declined/i.test(rawMsg);
      if (isUserRejected) {
        setStatusBanner(null);
        setErrorMessage('Wallet connection was cancelled.');
        return;
      }
      // Fallback to direct provider connect if Wallet Standard adapter throws Phantom MV3 "Unexpected error"
      if (fallbackKind) {
        try {
          const result = await connectExternalSolanaWallet(fallbackKind);
          onConnectWallet(result.walletAddress, 'solana_wallet', 'external_wallet_standard');
          setStatusBanner(null);
          onClose();
          return;
        } catch (fallbackErr) {
          setStatusBanner(null);
          const msg =
            fallbackErr instanceof Error && fallbackErr.message
              ? fallbackErr.message
              : err instanceof Error
                ? err.message
                : `Could not connect to ${walletName}.`;
          setErrorMessage(
            /unexpected error/i.test(msg)
              ? `${walletName} returned "Unexpected error". Unlock ${walletName} in your browser toolbar, ensure no other wallet popup is pending, and click Connect again.`
              : msg,
          );
          return;
        }
      }
      setStatusBanner(null);
      const msg =
        err instanceof Error
          ? err.message
          : `Could not connect to ${walletName}. Make sure the extension is unlocked and try again.`;
      setErrorMessage(
        /unexpected error/i.test(msg)
          ? `${walletName} returned "Unexpected error". Unlock ${walletName} in your browser toolbar and try again.`
          : msg,
      );
    } finally {
      setIsConnecting(false);
      setConnectingKind(null);
    }
  };

  const handleConnectExternal = async (kind: ExternalSolanaWalletKind, name: string) => {
    const matchingAdapter = adapterWallets.find(
      (w) =>
        w.adapter.name.toLowerCase().includes(name.toLowerCase()) &&
        (w.readyState === 'Installed' || w.readyState === 'Loadable'),
    );
    if (matchingAdapter) {
      await handleConnectAdapterWallet(matchingAdapter, kind);
      return;
    }

    soundEngine.playUiClick();
    setErrorMessage(null);
    setStatusBanner(`Connecting to ${name}...`);
    setIsConnecting(true);
    setConnectingKind(kind);

    try {
      const result = await connectExternalSolanaWallet(kind);
      onConnectWallet(result.walletAddress, 'solana_wallet', 'external_wallet_standard');
      setStatusBanner(null);
      onClose();
    } catch (err) {
      setStatusBanner(null);
      const msg =
        err instanceof Error
          ? err.message
          : `Could not connect to ${name}. Make sure the extension is unlocked and try again.`;
      setErrorMessage(
        /unexpected error/i.test(msg)
          ? `${name} returned "Unexpected error". Unlock ${name} in your browser toolbar and click Connect again.`
          : msg,
      );
    } finally {
      setIsConnecting(false);
      setConnectingKind(null);
    }
  };

  const handleInspectAddress = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playUiClick();
    setErrorMessage(null);
    setStatusBanner(null);

    const candidate = normalizeSolanaAddress(readOnlyInput);
    if (!isValidSolanaAddress(candidate)) {
      setErrorMessage('Enter a valid Solana wallet address (32–44 Base58 characters).');
      return;
    }

    saveActiveSolanaWalletRecord({
      walletAddress: candidate,
      providerKind: 'read_only',
      providerName: 'View Only',
    });
    onConnectWallet(candidate, 'guest', 'read_only');
    setReadOnlyInput('');
    onClose();
  };

  const handleDisconnect = async () => {
    soundEngine.playUiClick();
    setErrorMessage(null);
    await disconnectAdapter().catch(() => {});
    await disconnectExternalSolanaWallet();
    onDisconnectWallet?.();
    setStatusBanner('Wallet disconnected.');
  };

  const handleCopyAddress = async () => {
    if (!cleanCurrentAddress || typeof navigator === 'undefined' || !navigator.clipboard) return;
    soundEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(cleanCurrentAddress);
      setCopiedAddress(true);
      window.setTimeout(() => setCopiedAddress(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const primaryWallets = detectedWallets.filter((w) => w.kind === 'phantom' || w.kind === 'solflare');
  const clusterBadge = cluster === 'devnet' ? 'Solana Devnet' : 'Solana';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Connect Solana Wallet"
      data-solana-wallet-modal="true"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4 select-none"
    >
      <div className="relative w-full max-w-md rounded-[28px] bg-gradient-to-b from-[#171d2c]/92 via-[#111622]/92 to-[#0c101a]/95 border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.62)] text-white max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3.5 border-b border-white/12 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0">
              <SolanaBrandMark size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#14F195]">
                  Cerria
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[9.5px] font-semibold text-white/75">
                  {clusterBadge}
                </span>
              </div>
              <h2 className="mt-0.5 text-lg sm:text-xl font-semibold tracking-tight text-white leading-tight truncate">
                {cleanCurrentAddress ? 'Your Wallet' : 'Connect Wallet'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-solana-wallet-close="true"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/22 border border-white/18 text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            aria-label="Close Wallet Modal"
          >
            <X className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="px-5 pb-5 overflow-y-auto">
          {cleanCurrentAddress && (
            <div
              className={`mt-4 p-3.5 rounded-2xl border flex flex-col gap-2.5 ${
                isReadOnly
                  ? 'bg-amber-500/14 border-amber-400/35'
                  : 'bg-emerald-500/14 border-emerald-400/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[10.5px] font-semibold uppercase tracking-wide ${
                      isReadOnly ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {isReadOnly
                      ? 'View Only'
                      : isEmbedded
                        ? 'Google Wallet'
                        : 'Connected'}
                  </span>
                  <span className="text-white/25">·</span>
                  <a
                    href={getSolscanAccountUrl(cleanCurrentAddress, cluster)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200 hover:underline"
                  >
                    <span>Solscan</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  className="px-3 py-1 rounded-full bg-rose-500/20 hover:bg-rose-500/32 border border-rose-400/35 text-rose-200 text-[11px] font-semibold shrink-0 transition-colors cursor-pointer"
                >
                  Switch
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 bg-black/25 rounded-xl px-3 py-2 border border-white/10">
                <span className="text-xs font-mono font-semibold text-white truncate" title={cleanCurrentAddress}>
                  {formatShortSolanaAddress(cleanCurrentAddress, 6, 6)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyAddress()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-white/75 hover:text-white cursor-pointer shrink-0"
                  aria-label="Copy wallet address"
                >
                  {copiedAddress ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                      <span className="text-emerald-300">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              {isReadOnly && (
                <p className="text-[11px] text-amber-200/85 leading-snug">
                  View-only mode lets you inspect balances, but cannot approve payments or swaps.
                  Press Switch to sign in with Google or connect Phantom or Solflare.
                </p>
              )}
            </div>
          )}

          {statusBanner && (
            <div className="mt-3.5 px-3.5 py-2.5 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-xs font-medium text-sky-200">
              {statusBanner}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-3.5 px-3.5 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-xs font-medium text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          {!cleanCurrentAddress && (
            <div className="divide-y divide-white/12">
              {/* External Solana Wallets (Phantom & Solflare — Wallet Standard style) */}
              <section className="py-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white">
                    <Wallet className="w-3.5 h-3.5 text-[#14F195]" aria-hidden="true" />
                    <span>Connect a wallet on Solana</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setOfficialWalletModalVisible(true);
                    }}
                    className="text-[10.5px] font-semibold text-[#14F195] hover:underline cursor-pointer"
                  >
                    All Solana Wallets ↗
                  </button>
                </div>
                <p className="text-xs text-white/65 leading-relaxed">
                  Already use a Solana wallet (Phantom, Solflare, Backpack, etc.)? Connect your
                  wallet directly to pay and swap in Cerria, or click &ldquo;All Solana Wallets ↗&rdquo;.
                </p>

                <div className="space-y-2 pt-1">
                  {adapterWallets
                    .filter((w) => !['phantom', 'solflare'].includes(w.adapter.name.toLowerCase()))
                    .filter((w) => w.readyState === 'Installed' || w.readyState === 'Loadable')
                    .map((w) => (
                      <div
                        key={w.adapter.name}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/[0.06] border border-white/12"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white flex items-center gap-2">
                            {w.adapter.icon && (
                              <img
                                src={w.adapter.icon}
                                alt={w.adapter.name}
                                className="w-5 h-5 rounded-md shrink-0"
                              />
                            )}
                            <span>{w.adapter.name}</span>
                            <span className="px-1.5 py-0.5 rounded-full bg-emerald-400/18 text-emerald-300 text-[9.5px] font-semibold">
                              Ready
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isConnecting}
                          onClick={() => void handleConnectAdapterWallet(w)}
                          className="h-8 px-3.5 rounded-full bg-white/14 hover:bg-white/24 disabled:opacity-45 border border-white/18 text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0 active:scale-95"
                        >
                          {isConnecting ? 'Connecting...' : 'Connect'}
                        </button>
                      </div>
                    ))}
                  {primaryWallets.map((wallet) => {
                    const isBusy = isConnecting && connectingKind === wallet.kind;
                    return (
                      <div
                        key={wallet.kind}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/[0.06] border border-white/12"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white flex items-center gap-2">
                            {getWalletIcon(wallet.name) && (
                              <img
                                src={getWalletIcon(wallet.name)!}
                                alt={wallet.name}
                                className="w-5 h-5 rounded-md shrink-0"
                              />
                            )}
                            <span>{wallet.name}</span>
                            {wallet.installed ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-400/18 text-emerald-300 text-[9.5px] font-semibold">
                                Ready
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-white/55 text-[9.5px] font-medium">
                                Not installed
                              </span>
                            )}
                          </div>
                        </div>

                        {wallet.installed ? (
                          <button
                            type="button"
                            data-solana-wallet-option={wallet.kind}
                            disabled={isConnecting}
                            onClick={() => void handleConnectExternal(wallet.kind, wallet.name)}
                            className="h-8 px-3.5 rounded-full bg-white/14 hover:bg-white/24 disabled:opacity-45 border border-white/18 text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0 active:scale-95"
                          >
                            {isBusy ? 'Connecting...' : 'Connect'}
                          </button>
                        ) : (
                          <a
                            href={wallet.installUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => soundEngine.playUiClick()}
                            className="h-8 px-3 rounded-full bg-white/[0.07] hover:bg-white/14 border border-white/14 text-white/80 hover:text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors shrink-0"
                          >
                            <span>Get</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Option 3: View Any Address (Read-Only) */}
              <section className="pt-4 pb-1">
                <form onSubmit={handleInspectAddress} className="space-y-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/75">
                    <Eye className="w-3.5 h-3.5 text-white/60" aria-hidden="true" />
                    <span>Preview Any Address (View Only)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      data-solana-wallet-address-input="true"
                      value={readOnlyInput}
                      onChange={(e) => setReadOnlyInput(e.target.value)}
                      placeholder="Paste Solana address (e.g. 7xKp...9mQz)"
                      className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-white/[0.08] border border-white/16 text-xs font-mono text-white placeholder:text-white/40 placeholder:font-sans leading-normal focus:outline-none focus:ring-2 focus:ring-[#14F195]/45 focus:border-[#14F195]/70"
                    />
                    <button
                      type="submit"
                      disabled={isConnecting || !readOnlyInput.trim()}
                      data-solana-wallet-readonly-submit="true"
                      className="h-10 px-4 rounded-full bg-white/12 hover:bg-white/22 disabled:bg-white/8 disabled:text-white/35 border border-white/16 text-white font-semibold text-xs transition-colors cursor-pointer shrink-0 active:scale-95"
                    >
                      View
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
