import React, {
  Component,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import bs58 from 'bs58';
import {
  ensureGlobalFetchWritable,
  isValidPrivyAppId,
  normalizePrivyAppId,
} from './privyAuthConfig';
import { SOLANA_CONFIG, isValidSolanaAddress } from './solanaConfig';
import { broadcastSignedSolanaTransaction } from './solanaClient';
import type { SolanaPrivyChainId } from './solanaTypes';

export interface SafePrivyLinkedAccount {
  type?: string;
  address?: string;
  chainType?: string;
  walletClientType?: string;
}

export interface SafePrivyUser {
  id?: string;
  google?: {
    email?: string;
  };
  email?: {
    address?: string;
  };
  wallet?: {
    address?: string;
    chainType?: string;
    walletClientType?: string;
  };
  linkedAccounts?: SafePrivyLinkedAccount[];
}

export interface SafePrivySolanaWalletSummary {
  address: string;
  name: string;
  isPrivyEmbedded: boolean;
}

export interface SafePrivyLoginCallbacks {
  onComplete?: (params: {
    user: SafePrivyUser | null;
    wasAlreadyAuthenticated: boolean;
  }) => void;
  onError?: (error: unknown) => void;
}

export interface SafePrivySignMessageResult {
  signature: Uint8Array;
  signatureBase58: string;
  address: string;
}

export interface SafePrivySignTransactionResult {
  signedTransaction: Uint8Array;
  address: string;
}

export interface SafePrivySignAndSendTransactionResult {
  signature: Uint8Array;
  signatureBase58: string;
  address: string;
}

interface PrivyBridgeContextValue {
  ready: boolean;
  authenticated: boolean;
  user: SafePrivyUser | null;
  loading: boolean;
  oauthState: string;
  logout: () => Promise<void>;
  initGoogleOAuth: () => Promise<void>;
  registerLoginCallbacks: (callbacks: SafePrivyLoginCallbacks) => () => void;
  // Solana wallet surface (Embedded + External via @privy-io/react-auth/solana)
  solanaWalletsReady: boolean;
  solanaWalletAddress: string | null;
  solanaWallets: SafePrivySolanaWalletSummary[];
  createSolanaWallet: () => Promise<string>;
  signSolanaMessage: (
    message: string | Uint8Array,
    address?: string,
  ) => Promise<SafePrivySignMessageResult>;
  signSolanaTransaction: (
    transaction: Uint8Array,
    options?: { address?: string; chain?: SolanaPrivyChainId },
  ) => Promise<SafePrivySignTransactionResult>;
  signAndSendSolanaTransaction: (
    transaction: Uint8Array,
    options?: { address?: string; chain?: SolanaPrivyChainId; sponsor?: boolean },
  ) => Promise<SafePrivySignAndSendTransactionResult>;
  fundSolanaWallet: (
    address?: string,
    options?: { amount?: string },
  ) => Promise<void>;
  linkPrivyPasskey: () => Promise<void>;
  openPrivyMfaEnrollment: () => void;
  hasPrivyPasskeyLinked: boolean;
}

const FALLBACK_PRIVY_CONTEXT: PrivyBridgeContextValue = {
  ready: false,
  authenticated: false,
  user: null,
  loading: false,
  oauthState: 'initial',
  logout: async () => {},
  initGoogleOAuth: async () => {
    throw new Error('Privy Google OAuth is not initialized.');
  },
  registerLoginCallbacks: () => () => {},
  solanaWalletsReady: false,
  solanaWalletAddress: null,
  solanaWallets: [],
  createSolanaWallet: async () => {
    throw new Error('Privy Solana wallet is not initialized.');
  },
  signSolanaMessage: async () => {
    throw new Error('Privy Solana message signer is not initialized.');
  },
  signSolanaTransaction: async () => {
    throw new Error('Privy Solana transaction signer is not initialized.');
  },
  signAndSendSolanaTransaction: async () => {
    throw new Error('Privy Solana transaction sender is not initialized.');
  },
  fundSolanaWallet: async () => {
    throw new Error('Privy Solana funding is not initialized.');
  },
  linkPrivyPasskey: async () => {
    throw new Error('Privy passkey linking is not initialized.');
  },
  openPrivyMfaEnrollment: () => {},
  hasPrivyPasskeyLinked: false,
};

const PrivyBridgeContext = createContext<PrivyBridgeContextValue>(FALLBACK_PRIVY_CONTEXT);

export function ensureWindowFetchWritable(): void {
  if (typeof window !== 'undefined') {
    ensureGlobalFetchWritable(window);
  }
}

ensureWindowFetchWritable();

type PrivyModuleType = typeof import('@privy-io/react-auth');
type PrivySolanaModuleType = typeof import('@privy-io/react-auth/solana');
type SolanaKitModuleType = typeof import('@solana/kit');

interface HeadlessPrivyControllerProps {
  appId: string;
  callbacksRef: React.MutableRefObject<Set<SafePrivyLoginCallbacks>>;
  onSyncBridgeValue: (value: Omit<PrivyBridgeContextValue, 'registerLoginCallbacks'>) => void;
}

function readPreferredActiveExternalWalletAddress(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem('cerria_solana_active_wallet_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { walletAddress?: string; providerKind?: string };
    if (
      parsed?.walletAddress &&
      isValidSolanaAddress(parsed.walletAddress) &&
      parsed.providerKind &&
      parsed.providerKind !== 'privy_embedded' &&
      parsed.providerKind !== 'read_only'
    ) {
      return parsed.walletAddress.trim();
    }
    return null;
  } catch {
    return null;
  }
}

function isWalletPrivyEmbedded(w: { standardWallet?: unknown }): boolean {
  const std = w.standardWallet as { name?: string; isPrivyWallet?: boolean } | undefined;
  return Boolean(std?.isPrivyWallet) || (std?.name || '').toLowerCase().includes('privy');
}

function extractSolanaAddressFromUser(user: SafePrivyUser | null): string | null {
  if (!user) return null;
  const linked = Array.isArray(user.linkedAccounts) ? user.linkedAccounts : [];
  // Prefer an external linked Solana wallet over Privy embedded wallet so Phantom/Solflare are never shadowed
  const externalSol = linked.find(
    (acc) =>
      acc?.type === 'wallet' &&
      acc?.chainType === 'solana' &&
      acc?.walletClientType !== 'privy' &&
      isValidSolanaAddress(acc?.address),
  );
  if (externalSol?.address) return externalSol.address.trim();

  if (
    user.wallet?.chainType === 'solana' &&
    user.wallet.address &&
    isValidSolanaAddress(user.wallet.address)
  ) {
    return user.wallet.address.trim();
  }
  const embedded = linked.find(
    (acc) =>
      acc?.type === 'wallet' &&
      acc?.chainType === 'solana' &&
      acc?.walletClientType === 'privy' &&
      isValidSolanaAddress(acc?.address),
  );
  if (embedded?.address) return embedded.address.trim();

  const anySol = linked.find(
    (acc) =>
      acc?.type === 'wallet' &&
      acc?.chainType === 'solana' &&
      isValidSolanaAddress(acc?.address),
  );
  return anySol?.address ? anySol.address.trim() : null;
}

function createHeadlessPrivyController(
  PrivyMod: PrivyModuleType,
  PrivySolanaMod: PrivySolanaModuleType,
  SolanaKitMod: SolanaKitModuleType | null,
) {
  const { PrivyProvider, usePrivy, useLoginWithOAuth, useMfaEnrollment } = PrivyMod;
  const {
    toSolanaWalletConnectors,
    useWallets,
    useCreateWallet,
    useSignMessage,
    useSignTransaction,
    useSignAndSendTransaction,
    useFundWallet,
  } = PrivySolanaMod;

  function ActivePrivySync({
    callbacksRef,
    onSyncBridgeValue,
  }: Omit<HeadlessPrivyControllerProps, 'appId'>) {
    const { ready, authenticated, user, logout, linkPasskey } = usePrivy();
    const { showMfaEnrollmentModal } = useMfaEnrollment();
    const { initOAuth, loading, state } = useLoginWithOAuth({
      onComplete: (params) => {
        callbacksRef.current.forEach((cb) => {
          cb.onComplete?.({
            user: (params.user as SafePrivyUser | null) ?? null,
            wasAlreadyAuthenticated: Boolean(params.wasAlreadyAuthenticated),
          });
        });
      },
      onError: (err) => {
        callbacksRef.current.forEach((cb) => {
          cb.onError?.(err);
        });
      },
    });

    const { wallets: connectedSolanaWallets = [], ready: solanaWalletsReady = false } =
      useWallets();
    const { createWallet } = useCreateWallet();
    const { signMessage } = useSignMessage();
    const { signTransaction } = useSignTransaction();
    const { signAndSendTransaction } = useSignAndSendTransaction();
    const { fundWallet } = useFundWallet();

    const safeUser = (user as SafePrivyUser | null) ?? null;

    const walletSummaries = useMemo<SafePrivySolanaWalletSummary[]>(() => {
      return connectedSolanaWallets
        .filter((w) => w && isValidSolanaAddress(w.address))
        .map((w) => {
          const stdWallet = w.standardWallet as { name?: string; isPrivyWallet?: boolean } | undefined;
          const name = stdWallet?.name || 'Solana Wallet';
          const isPrivyEmbedded =
            Boolean(stdWallet?.isPrivyWallet) || name.toLowerCase().includes('privy');
          return {
            address: w.address.trim(),
            name,
            isPrivyEmbedded,
          };
        });
    }, [connectedSolanaWallets]);

    const primarySolanaAddress = useMemo<string | null>(() => {
      // Never shadow an explicitly connected external wallet (Phantom/Solflare/Backpack) with Privy's embedded wallet.
      const preferredExternal = readPreferredActiveExternalWalletAddress();
      if (preferredExternal) {
        const matched = walletSummaries.find((w) => w.address === preferredExternal);
        if (matched) return matched.address;
      }
      const external = walletSummaries.find((w) => !w.isPrivyEmbedded);
      if (external) return external.address;
      const embedded = walletSummaries.find((w) => w.isPrivyEmbedded);
      if (embedded) return embedded.address;
      return extractSolanaAddressFromUser(safeUser);
    }, [walletSummaries, safeUser]);

    const resolveConnectedWallet = (preferredAddress?: string) => {
      if (preferredAddress) {
        const clean = preferredAddress.trim();
        const exact = connectedSolanaWallets.find((w) => w.address.trim() === clean);
        if (exact) return exact;
      }
      const preferredExternal = readPreferredActiveExternalWalletAddress();
      if (preferredExternal) {
        const matched = connectedSolanaWallets.find((w) => w.address.trim() === preferredExternal);
        if (matched) return matched;
      }
      const external = connectedSolanaWallets.find((w) => !isWalletPrivyEmbedded(w));
      if (external) return external;
      const embedded = connectedSolanaWallets.find((w) => isWalletPrivyEmbedded(w));
      return embedded ?? connectedSolanaWallets[0] ?? null;
    };

    const actionsRef = useRef<{
      logout: () => Promise<void>;
      initGoogleOAuth: () => Promise<void>;
      createSolanaWallet: () => Promise<string>;
      signSolanaMessage: (
        message: string | Uint8Array,
        address?: string,
      ) => Promise<SafePrivySignMessageResult>;
      signSolanaTransaction: (
        transaction: Uint8Array,
        options?: { address?: string; chain?: SolanaPrivyChainId },
      ) => Promise<SafePrivySignTransactionResult>;
      signAndSendSolanaTransaction: (
        transaction: Uint8Array,
        options?: { address?: string; chain?: SolanaPrivyChainId; sponsor?: boolean },
      ) => Promise<SafePrivySignAndSendTransactionResult>;
      fundSolanaWallet: (address?: string, options?: { amount?: string }) => Promise<void>;
      linkPrivyPasskey: () => Promise<void>;
      openPrivyMfaEnrollment: () => void;
    }>(null!);

    actionsRef.current = {
      logout: async () => {
        await logout();
      },
      initGoogleOAuth: async () => {
        await initOAuth({ provider: 'google' });
      },
      createSolanaWallet: async (): Promise<string> => {
        const res = await createWallet();
        const addr = res?.wallet?.address?.trim() ?? '';
        if (!isValidSolanaAddress(addr)) {
          throw new Error('Could not create Privy embedded Solana wallet.');
        }
        return addr;
      },
      signSolanaMessage: async (
        message: string | Uint8Array,
        address?: string,
      ): Promise<SafePrivySignMessageResult> => {
        const wallet = resolveConnectedWallet(address);
        if (!wallet) {
          throw new Error('No connected Solana wallet available to sign message.');
        }
        const messageBytes =
          typeof message === 'string' ? new TextEncoder().encode(message) : message;
        const { signature } = await signMessage({
          message: messageBytes,
          wallet,
        });
        return {
          signature,
          signatureBase58: bs58.encode(signature),
          address: wallet.address.trim(),
        };
      },
      signSolanaTransaction: async (
        transaction: Uint8Array,
        options?: { address?: string; chain?: SolanaPrivyChainId },
      ): Promise<SafePrivySignTransactionResult> => {
        const wallet = resolveConnectedWallet(options?.address);
        if (!wallet) {
          throw new Error('No connected Solana wallet available to sign transaction.');
        }
        const chain = options?.chain ?? SOLANA_CONFIG.privyChainId;
        const { signedTransaction } = await signTransaction({
          transaction,
          wallet,
          chain,
        });
        return {
          signedTransaction,
          address: wallet.address.trim(),
        };
      },
      signAndSendSolanaTransaction: async (
        transaction: Uint8Array,
        options?: { address?: string; chain?: SolanaPrivyChainId; sponsor?: boolean },
      ): Promise<SafePrivySignAndSendTransactionResult> => {
        const wallet = resolveConnectedWallet(options?.address);
        if (!wallet) {
          throw new Error('No connected Solana wallet available to send transaction.');
        }
        const chain = options?.chain ?? SOLANA_CONFIG.privyChainId;
        if (options?.sponsor) {
          const { signature } = await signAndSendTransaction({
            transaction,
            wallet,
            chain,
            options: { sponsor: true },
          });
          return {
            signature,
            signatureBase58: bs58.encode(signature),
            address: wallet.address.trim(),
          };
        }
        // Sign ONLY inside Privy's modal, then broadcast through our backend `/api/solana`
        // RPC proxy (multi-RPC failover) instead of Privy's browser-side public Devnet RPC
        // which frequently fails with opaque "Something went wrong." errors on rate-limit/WS drops.
        const { signedTransaction } = await signTransaction({
          transaction,
          wallet,
          chain,
        });
        const cluster = chain === 'solana:mainnet' ? 'mainnet-beta' : 'devnet';
        const signatureBase58 = await broadcastSignedSolanaTransaction(signedTransaction, {
          cluster,
        });
        return {
          signature: bs58.decode(signatureBase58),
          signatureBase58,
          address: wallet.address.trim(),
        };
      },
      fundSolanaWallet: async (
        address?: string,
        options?: { amount?: string },
      ): Promise<void> => {
        const targetAddress = (address || primarySolanaAddress || '').trim();
        if (!isValidSolanaAddress(targetAddress)) {
          throw new Error('No valid Solana wallet address available for funding.');
        }
        await fundWallet({
          address: targetAddress,
          options: {
            chain: SOLANA_CONFIG.privyChainId,
            ...(options?.amount ? { amount: options.amount } : {}),
          },
        });
      },
      linkPrivyPasskey: async (): Promise<void> => {
        await linkPasskey();
      },
      openPrivyMfaEnrollment: (): void => {
        showMfaEnrollmentModal();
      },
    };

    const statusStr = state?.status ?? 'initial';
    const userEmail = safeUser?.google?.email || safeUser?.email?.address || '';
    const walletsSignature = walletSummaries
      .map((w) => `${w.address}:${w.isPrivyEmbedded ? '1' : '0'}`)
      .join(',');

    const hasPrivyPasskeyLinked = Boolean(
      safeUser?.linkedAccounts?.some((acc) => acc?.type === 'passkey'),
    );

    useEffect(() => {
      onSyncBridgeValue({
        ready,
        authenticated,
        user: safeUser,
        loading: Boolean(loading),
        oauthState: statusStr,
        logout: () => actionsRef.current.logout(),
        initGoogleOAuth: () => actionsRef.current.initGoogleOAuth(),
        solanaWalletsReady: Boolean(solanaWalletsReady),
        solanaWalletAddress: primarySolanaAddress,
        solanaWallets: walletSummaries,
        createSolanaWallet: () => actionsRef.current.createSolanaWallet(),
        signSolanaMessage: (message, address) =>
          actionsRef.current.signSolanaMessage(message, address),
        signSolanaTransaction: (tx, opts) => actionsRef.current.signSolanaTransaction(tx, opts),
        signAndSendSolanaTransaction: (tx, opts) =>
          actionsRef.current.signAndSendSolanaTransaction(tx, opts),
        fundSolanaWallet: (address, opts) => actionsRef.current.fundSolanaWallet(address, opts),
        linkPrivyPasskey: () => actionsRef.current.linkPrivyPasskey(),
        openPrivyMfaEnrollment: () => actionsRef.current.openPrivyMfaEnrollment(),
        hasPrivyPasskeyLinked,
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
      ready,
      authenticated,
      userEmail,
      loading,
      statusStr,
      solanaWalletsReady,
      primarySolanaAddress,
      walletsSignature,
      hasPrivyPasskeyLinked,
      onSyncBridgeValue,
    ]);

    return null;
  }

  return function HeadlessPrivyController({
    appId,
    callbacksRef,
    onSyncBridgeValue,
  }: HeadlessPrivyControllerProps) {
    ensureWindowFetchWritable();

    const solanaConnectors = useMemo(() => {
      try {
        return toSolanaWalletConnectors({ shouldAutoConnect: true });
      } catch {
        return undefined;
      }
    }, []);

    const solanaRpcs = useMemo(() => {
      if (!SolanaKitMod?.createSolanaRpc || !SolanaKitMod?.createSolanaRpcSubscriptions) {
        return undefined;
      }
      try {
        const mainnetRpcUrl =
          SOLANA_CONFIG.cluster === 'mainnet-beta'
            ? SOLANA_CONFIG.rpcUrl
            : SOLANA_CONFIG.mainnetRpcUrl;
        const mainnetWsUrl =
          SOLANA_CONFIG.cluster === 'mainnet-beta'
            ? SOLANA_CONFIG.wsUrl
            : SOLANA_CONFIG.mainnetWsUrl;
        const devnetRpcUrl =
          SOLANA_CONFIG.cluster === 'devnet' ? SOLANA_CONFIG.rpcUrl : SOLANA_CONFIG.devnetRpcUrl;
        const devnetWsUrl =
          SOLANA_CONFIG.cluster === 'devnet' ? SOLANA_CONFIG.wsUrl : SOLANA_CONFIG.devnetWsUrl;

        return {
          'solana:mainnet': {
            rpc: SolanaKitMod.createSolanaRpc(mainnetRpcUrl),
            rpcSubscriptions: SolanaKitMod.createSolanaRpcSubscriptions(mainnetWsUrl),
            blockExplorerUrl: 'https://solscan.io',
          },
          'solana:devnet': {
            rpc: SolanaKitMod.createSolanaRpc(devnetRpcUrl),
            rpcSubscriptions: SolanaKitMod.createSolanaRpcSubscriptions(devnetWsUrl),
            blockExplorerUrl: 'https://solscan.io?cluster=devnet',
          },
        };
      } catch {
        return undefined;
      }
    }, []);

    return (
      <PrivyProvider
        appId={appId}
        config={{
          loginMethods: ['google', 'wallet'],
          appearance: {
            theme: 'dark',
            accentColor: '#14F195',
            walletChainType: 'solana-only',
            walletList: ['detected_solana_wallets', 'phantom', 'solflare', 'backpack'],
            showWalletLoginFirst: false,
          },
          embeddedWallets: {
            ethereum: {
              createOnLogin: 'off',
            },
            solana: {
              createOnLogin: 'users-without-wallets',
            },
          },
          externalWallets: {
            walletConnect: {
              enabled: false,
            },
            ...(solanaConnectors
              ? {
                  solana: {
                    connectors: solanaConnectors,
                  },
                }
              : {}),
          },
          ...(solanaRpcs
            ? {
                solana: {
                  rpcs: solanaRpcs as NonNullable<
                    NonNullable<React.ComponentProps<typeof PrivyProvider>['config']>['solana']
                  >['rpcs'],
                },
              }
            : {}),
        }}
      >
        <ActivePrivySync callbacksRef={callbacksRef} onSyncBridgeValue={onSyncBridgeValue} />
      </PrivyProvider>
    );
  };
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class PrivyErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

export function SafePrivyProvider({
  appId,
  children,
}: {
  appId?: string | null;
  children: React.ReactNode;
}) {
  const normalizedAppId = normalizePrivyAppId(appId);
  const valid = isValidPrivyAppId(normalizedAppId);
  const callbacksRef = useRef<Set<SafePrivyLoginCallbacks>>(new Set());
  const [bridgeState, setBridgeState] = useState<
    Omit<PrivyBridgeContextValue, 'registerLoginCallbacks'>
  >(() => ({
    ready: false,
    authenticated: false,
    user: null,
    loading: false,
    oauthState: 'initial',
    logout: FALLBACK_PRIVY_CONTEXT.logout,
    initGoogleOAuth: FALLBACK_PRIVY_CONTEXT.initGoogleOAuth,
    solanaWalletsReady: false,
    solanaWalletAddress: null,
    solanaWallets: [],
    createSolanaWallet: FALLBACK_PRIVY_CONTEXT.createSolanaWallet,
    signSolanaMessage: FALLBACK_PRIVY_CONTEXT.signSolanaMessage,
    signSolanaTransaction: FALLBACK_PRIVY_CONTEXT.signSolanaTransaction,
    signAndSendSolanaTransaction: FALLBACK_PRIVY_CONTEXT.signAndSendSolanaTransaction,
    fundSolanaWallet: FALLBACK_PRIVY_CONTEXT.fundSolanaWallet,
    linkPrivyPasskey: FALLBACK_PRIVY_CONTEXT.linkPrivyPasskey,
    openPrivyMfaEnrollment: FALLBACK_PRIVY_CONTEXT.openPrivyMfaEnrollment,
    hasPrivyPasskeyLinked: false,
  }));

  const [HeadlessController, setHeadlessController] =
    useState<React.ComponentType<HeadlessPrivyControllerProps> | null>(null);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    ensureWindowFetchWritable();
    void Promise.all([
      import('@privy-io/react-auth'),
      import('@privy-io/react-auth/solana'),
      import('@solana/kit').catch(() => null),
    ])
      .then(([privyMod, privySolanaMod, solanaKitMod]) => {
        if (!cancelled) {
          ensureWindowFetchWritable();
          setHeadlessController(() =>
            createHeadlessPrivyController(privyMod, privySolanaMod, solanaKitMod),
          );
        }
      })
      .catch(() => {
        // Keep fallback context if SDK fails to initialize
      });
    return () => {
      cancelled = true;
    };
  }, [valid]);

  const registerLoginCallbacks = React.useCallback((cb: SafePrivyLoginCallbacks) => {
    callbacksRef.current.add(cb);
    return () => {
      callbacksRef.current.delete(cb);
    };
  }, []);

  const contextValue: PrivyBridgeContextValue = {
    ...bridgeState,
    registerLoginCallbacks,
  };

  return (
    <PrivyBridgeContext.Provider value={contextValue}>
      {valid && HeadlessController && (
        <PrivyErrorBoundary>
          <HeadlessController
            appId={normalizedAppId}
            callbacksRef={callbacksRef}
            onSyncBridgeValue={setBridgeState}
          />
        </PrivyErrorBoundary>
      )}
      {children}
    </PrivyBridgeContext.Provider>
  );
}

export function useSafePrivy() {
  const ctx = useContext(PrivyBridgeContext);
  return {
    ready: ctx.ready,
    authenticated: ctx.authenticated,
    user: ctx.user,
    logout: ctx.logout,
    solanaWalletsReady: ctx.solanaWalletsReady,
    solanaWalletAddress: ctx.solanaWalletAddress,
    solanaWallets: ctx.solanaWallets,
    createSolanaWallet: ctx.createSolanaWallet,
    signSolanaMessage: ctx.signSolanaMessage,
    signSolanaTransaction: ctx.signSolanaTransaction,
    signAndSendSolanaTransaction: ctx.signAndSendSolanaTransaction,
    fundSolanaWallet: ctx.fundSolanaWallet,
    linkPrivyPasskey: ctx.linkPrivyPasskey,
    openPrivyMfaEnrollment: ctx.openPrivyMfaEnrollment,
    hasPrivyPasskeyLinked: ctx.hasPrivyPasskeyLinked,
  };
}

export function useSafePrivySolana() {
  const ctx = useContext(PrivyBridgeContext);
  return {
    ready: ctx.solanaWalletsReady,
    walletAddress: ctx.solanaWalletAddress,
    wallets: ctx.solanaWallets,
    createWallet: ctx.createSolanaWallet,
    signMessage: ctx.signSolanaMessage,
    signTransaction: ctx.signSolanaTransaction,
    signAndSendTransaction: ctx.signAndSendSolanaTransaction,
  };
}

export function useSafePrivyLogin(callbacks?: SafePrivyLoginCallbacks) {
  const ctx = useContext(PrivyBridgeContext);
  const registerLoginCallbacks = ctx.registerLoginCallbacks;
  const callbacksRef = useRef<SafePrivyLoginCallbacks | undefined>(callbacks);
  callbacksRef.current = callbacks;

  useEffect(() => {
    return registerLoginCallbacks({
      onComplete: (params) => callbacksRef.current?.onComplete?.(params),
      onError: (err) => callbacksRef.current?.onError?.(err),
    });
  }, [registerLoginCallbacks]);

  return {
    initGoogleOAuth: ctx.initGoogleOAuth,
    loading: ctx.loading,
    oauthState: ctx.oauthState,
  };
}
