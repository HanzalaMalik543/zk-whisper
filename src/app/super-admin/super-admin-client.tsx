"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Shield, Lock, Fingerprint } from "lucide-react";
import { m, Transition } from "framer-motion";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  CopyButton,
  EmptyState,
  Skeleton,
  SkeletonCard,
  SkeletonTable,
} from "@/components/v11";
import { InnerPageShell } from "@/components/layout";

const standardTransition: Transition = {
  duration: 0.5,
  ease: [0.22, 1, 0.36, 1] as const,
};

const SEPOLIA_CHAIN_ID = 11155111;
const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7";

type OrgStatus = "PENDING" | "ACTIVE" | "SUSPENDED";

interface Organization {
  id: string;
  orgId: string;
  name: string;
  domain: string;
  adminWallet: string;
  status: OrgStatus;
  createdAt: string;
}

interface AuthState {
  authenticated: boolean;
  wallet: string | null;
  role: string | null;
}

interface WalletState {
  isConnected: boolean;
  address: string | null;
  chainId: number | null;
}

interface CreateOrgForm {
  name: string;
  domain: string;
  adminWallet: string;
}

interface TrendData {
  date: string;
  count: number;
}

interface AnalyticsData {
  totalOrgs: number;
  activeOrgs: number;
  pausedOrgs: number;
  totalReports: number;
  reportsLast30d: number;
  activeInvites: number;
  orgsTrend: TrendData[];
  platformReportTrend: TrendData[];
}

function buildSiweMessage(
  address: string,
  nonce: string,
  chainId: number
): string {
  const domain = window.location.host;
  const uri = window.location.origin;
  const issuedAt = new Date().toISOString();
  const expirationTime = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  return `${domain} wants you to sign in with your Ethereum account:
${address}

Sign in to ZK-Whisper

URI: ${uri}
Version: 1
Chain ID: ${chainId}
Nonce: ${nonce}
Issued At: ${issuedAt}
Expiration Time: ${expirationTime}`;
}

export default function SuperAdminClient() {
  const [authState, setAuthState] = useState<AuthState>({
    authenticated: false,
    wallet: null,
    role: null,
  });
  const [walletState, setWalletState] = useState<WalletState>({
    isConnected: false,
    address: null,
    chainId: null,
  });
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createForm, setCreateForm] = useState<CreateOrgForm>({
    name: "",
    domain: "",
    adminWallet: "",
  });
  const [createError, setCreateError] = useState<string | null>(null);
  const [updatingOrgId, setUpdatingOrgId] = useState<string | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<string>("30d");
  const [orgStatusFilter, setOrgStatusFilter] = useState<"All" | "ACTIVE" | "PENDING" | "SUSPENDED">("All");

  const checkAuth = useCallback(async (): Promise<AuthState> => {
    try {
      const response = await fetch("/api/auth/me");
      if (!response.ok) {
        return { authenticated: false, wallet: null, role: null };
      }
      const data = await response.json();
      return {
        authenticated: data.authenticated,
        wallet: data.wallet ?? null,
        role: data.role ?? null,
      };
    } catch {
      return { authenticated: false, wallet: null, role: null };
    }
  }, []);

  const fetchOrganizations = useCallback(async (): Promise<Organization[]> => {
    try {
      const response = await fetch("/api/super-admin/orgs");
      if (!response.ok) {
        throw new Error("Failed to fetch organizations");
      }
      const data = await response.json();
      return data.organizations ?? [];
    } catch {
      return [];
    }
  }, []);

  const fetchAnalytics = useCallback(async (range: string): Promise<AnalyticsData | null> => {
    try {
      const response = await fetch(`/api/super-admin/analytics?range=${range}`);
      if (!response.ok) {
        return null;
      }
      return await response.json();
    } catch {
      return null;
    }
  }, []);

  const checkWalletConnection = useCallback(async (): Promise<WalletState> => {
    if (typeof window === "undefined" || !window.ethereum) {
      return { isConnected: false, address: null, chainId: null };
    }
    try {
      const accounts = (await window.ethereum.request({
        method: "eth_accounts",
      })) as string[];
      const chainIdHex = (await window.ethereum.request({
        method: "eth_chainId",
      })) as string;
      const chainId = parseInt(chainIdHex, 16);

      if (accounts.length > 0) {
        return { isConnected: true, address: accounts[0], chainId };
      }
      return { isConnected: false, address: null, chainId };
    } catch {
      return { isConnected: false, address: null, chainId: null };
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initialize() {
      const auth = await checkAuth();

      if (!isMounted) return;

      if (auth.authenticated && auth.role === "SUPER_ADMIN") {
        setAuthState(auth);
        const [orgs, analyticsData] = await Promise.all([
          fetchOrganizations(),
          fetchAnalytics(analyticsRange),
        ]);
        if (!isMounted) return;
        setOrganizations(orgs);
        setAnalytics(analyticsData);
        setIsLoading(false);
        setIsAnalyticsLoading(false);
        return;
      }

      setAuthState({ authenticated: false, wallet: null, role: null });

      const wallet = await checkWalletConnection();
      if (!isMounted) return;
      setWalletState(wallet);
      setIsLoading(false);
      setIsAnalyticsLoading(false);
    }

    initialize();

    return () => {
      isMounted = false;
    };
  }, [checkAuth, fetchOrganizations, fetchAnalytics, checkWalletConnection, analyticsRange]);

  useEffect(() => {
    if (!authState.authenticated || authState.role !== "SUPER_ADMIN") return;

    let isMounted = true;

    const loadingTimeout = setTimeout(() => {
      if (isMounted) {
        setIsAnalyticsLoading(true);
      }
    }, 0);

    fetchAnalytics(analyticsRange).then((data) => {
      if (isMounted) {
        setAnalytics(data);
        setIsAnalyticsLoading(false);
      }
    });

    return () => {
      isMounted = false;
      clearTimeout(loadingTimeout);
    };
  }, [analyticsRange, authState.authenticated, authState.role, fetchAnalytics]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.ethereum) return;

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      if (accounts.length === 0) {
        setWalletState({ isConnected: false, address: null, chainId: null });
        setAuthState({ authenticated: false, wallet: null, role: null });
      } else {
        setWalletState((prev) => ({
          ...prev,
          isConnected: true,
          address: accounts[0],
        }));
      }
    };

    const handleChainChanged = (...args: unknown[]) => {
      const chainIdHex = args[0] as string;
      const chainId = parseInt(chainIdHex, 16);
      setWalletState((prev) => ({ ...prev, chainId }));
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      window.ethereum?.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum?.removeListener("chainChanged", handleChainChanged);
    };
  }, []);

  const handleConnectWallet = async () => {
    if (!window.ethereum) {
      setError("MetaMask is not installed. Please install MetaMask to continue.");
      return;
    }

    setIsConnecting(true);
    setError(null);

    try {
      const accounts = (await window.ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      const chainIdHex = (await window.ethereum.request({
        method: "eth_chainId",
      })) as string;
      const chainId = parseInt(chainIdHex, 16);

      setWalletState({
        isConnected: true,
        address: accounts[0],
        chainId,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to connect wallet";
      setError(message);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectWallet = async () => {
    if (authState.authenticated) {
      try {
        await fetch("/api/auth/logout", { method: "POST" });
      } catch {
        //
      }
      setAuthState({ authenticated: false, wallet: null, role: null });
      setOrganizations([]);
      setAnalytics(null);
    }

    try {
      if (window.ethereum) {
        await window.ethereum.request({
          method: "wallet_revokePermissions",
          params: [{ eth_accounts: {} }],
        });
      }
    } catch {
      //
    }

    setWalletState({ isConnected: false, address: null, chainId: null });
    setError(null);
  };

  const handleSwitchNetwork = async () => {
    if (!window.ethereum) return;

    setIsSwitchingNetwork(true);
    setError(null);

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
      });
    } catch (err) {
      const switchError = err as { code?: number };
      if (switchError.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: SEPOLIA_CHAIN_ID_HEX,
                chainName: "Sepolia",
                nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
                rpcUrls: ["https://rpc.sepolia.org"],
                blockExplorerUrls: ["https://sepolia.etherscan.io"],
              },
            ],
          });
        } catch {
          setError("Failed to add Sepolia network");
        }
      } else {
        const message = err instanceof Error ? err.message : "Failed to switch network";
        setError(message);
      }
    } finally {
      setIsSwitchingNetwork(false);
    }
  };

  const handleSignIn = async () => {
    if (!window.ethereum || !walletState.address) return;

    setIsSigning(true);
    setError(null);

    try {
      const nonceResponse = await fetch("/api/auth/nonce");
      if (!nonceResponse.ok) {
        throw new Error("Failed to get nonce");
      }
      const { nonce } = await nonceResponse.json();

      const message = buildSiweMessage(walletState.address, nonce, SEPOLIA_CHAIN_ID);

      const signature = (await window.ethereum.request({
        method: "personal_sign",
        params: [message, walletState.address],
      })) as string;

      const verifyResponse = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, signature }),
      });

      if (!verifyResponse.ok) {
        const data = await verifyResponse.json();
        throw new Error(data.error ?? "Verification failed");
      }

      const authData = await verifyResponse.json();

      if (authData.role !== "SUPER_ADMIN") {
        setError("This wallet is not authorized as a Super Admin");
        return;
      }

      setAuthState({
        authenticated: true,
        wallet: authData.wallet,
        role: authData.role,
      });

      const [orgs, analyticsData] = await Promise.all([
        fetchOrganizations(),
        fetchAnalytics(analyticsRange),
      ]);
      setOrganizations(orgs);
      setAnalytics(analyticsData);
      setIsAnalyticsLoading(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign in failed";
      setError(message);
    } finally {
      setIsSigning(false);
    }
  };

  const handleStatusChange = async (orgId: string, newStatus: OrgStatus) => {
    setError(null);
    setUpdatingOrgId(orgId);

    try {
      const response = await fetch(`/api/super-admin/orgs/${orgId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Failed to update status");
      }

      setOrganizations((prev) =>
        prev.map((org) => (org.id === orgId ? { ...org, status: newStatus } : org))
      );

      const analyticsData = await fetchAnalytics(analyticsRange);
      setAnalytics(analyticsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update organization status");
    } finally {
      setUpdatingOrgId(null);
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setIsCreating(true);

    try {
      const response = await fetch("/api/super-admin/orgs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to create organization");
      }

      setOrganizations((prev) => [data.organization, ...prev]);
      setShowCreateModal(false);
      setCreateForm({ name: "", domain: "", adminWallet: "" });

      const analyticsData = await fetchAnalytics(analyticsRange);
      setAnalytics(analyticsData);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create organization");
    } finally {
      setIsCreating(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      //
    }
    setAuthState({ authenticated: false, wallet: null, role: null });
    setOrganizations([]);
    setAnalytics(null);
  };

  const getStatusBadgeStyles = (status: OrgStatus): string => {
    switch (status) {
      case "ACTIVE":
        return "bg-[var(--emerald-soft)] text-[var(--emerald)]";
      case "PENDING":
        return "bg-[var(--amber-soft)] text-[var(--amber)]";
      case "SUSPENDED":
        return "bg-[var(--crimson-soft)] text-[var(--crimson)]";
      default:
        return "bg-[var(--slate-status-soft)] text-[var(--slate-status)]";
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--canvas-bg)]">
        <header className="border-b border-[var(--border-hairline)] bg-[var(--surface)]">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
            <Skeleton className="h-7 w-48" />
            <div className="flex items-center gap-4">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-8 w-16 rounded-md" />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
          <div className="mb-8">
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
          <SkeletonTable rows={5} />
        </main>
      </div>
    );
  }

  if (!authState.authenticated || authState.role !== "SUPER_ADMIN") {
    const isWrongNetwork = walletState.isConnected && walletState.chainId !== SEPOLIA_CHAIN_ID;

    return (
      <InnerPageShell
        eyebrow="Platform Administration"
        title="Super Admin Login"
        description="Sign in with your Ethereum wallet to access the platform administration dashboard."
        icon={<Shield className="w-4 h-4" />}
      >
        <div className="grid gap-8 lg:grid-cols-12">
            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={standardTransition}
              className="lg:col-span-7"
            >
              <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 sm:p-8 shadow-sm">
                <h2 className="mb-2 text-xl font-semibold text-[var(--midnight-navy)] font-display">
                  Wallet Authentication
                </h2>
                <p className="mb-6 text-sm text-[var(--ink-secondary)]">
                  Connect your MetaMask wallet and sign a message to verify your identity.
                </p>

                {error && (
                  <div className="mb-4 rounded-lg bg-[var(--crimson-soft)] p-3 text-sm text-[var(--crimson)]">
                    {error}
                  </div>
                )}

                <div className="space-y-4">
                  {!walletState.isConnected && (
                    <button
                      onClick={handleConnectWallet}
                      disabled={isConnecting}
                      className="w-full rounded-lg bg-[var(--royal-sapphire)] px-4 py-3 font-medium text-white hover:bg-[var(--royal-sapphire-hover)] disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                    >
                      {isConnecting ? "Connecting..." : "Connect MetaMask"}
                    </button>
                  )}

                  {walletState.isConnected && isWrongNetwork && (
                    <div className="space-y-3">
                      <div className="rounded-lg bg-[var(--amber-soft)] p-3 text-sm text-[var(--amber)]">
                        Please switch to Sepolia network (Chain ID: {SEPOLIA_CHAIN_ID})
                      </div>
                      <button
                        onClick={handleSwitchNetwork}
                        disabled={isSwitchingNetwork}
                        className="w-full rounded-lg bg-[var(--amber)] px-4 py-3 font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                      >
                        {isSwitchingNetwork ? "Switching..." : "Switch to Sepolia"}
                      </button>
                      <button
                        onClick={handleDisconnectWallet}
                        className="w-full rounded-lg bg-[var(--surface-muted)] px-4 py-3 font-medium text-[var(--midnight-navy)] hover:bg-[var(--midnight-navy)]/10 transition-colors"
                      >
                        Disconnect
                      </button>
                    </div>
                  )}

                  {walletState.isConnected && !isWrongNetwork && (
                    <div className="space-y-3">
                      <div className="rounded-lg bg-[var(--surface-muted)] p-3">
                        <p className="text-xs text-[var(--ink-muted)]">Connected Wallet</p>
                        <p className="font-mono text-sm text-[var(--midnight-navy)]">
                          {walletState.address?.slice(0, 6)}...{walletState.address?.slice(-4)}
                        </p>
                      </div>
                      <button
                        onClick={handleSignIn}
                        disabled={isSigning}
                        className="w-full rounded-lg bg-[var(--emerald)] px-4 py-3 font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                      >
                        {isSigning ? "Signing..." : "Sign In with Ethereum"}
                      </button>
                      <button
                        onClick={handleDisconnectWallet}
                        className="w-full rounded-lg bg-[var(--surface-muted)] px-4 py-3 font-medium text-[var(--midnight-navy)] hover:bg-[var(--midnight-navy)]/10 transition-colors"
                      >
                        Disconnect
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </m.div>

            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...standardTransition, delay: 0.1 }}
              className="lg:col-span-5"
            >
              <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 shadow-sm hover:shadow-lg hover:shadow-[var(--royal-sapphire)]/5 hover:border-[var(--royal-sapphire)]/30 transition-all">
                <h3 className="mb-4 text-lg font-semibold text-[var(--midnight-navy)] font-display">
                  Platform Security
                </h3>

                <div className="space-y-4 mb-6">
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center">
                      <Lock className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--midnight-navy)]">Role-Based Access</p>
                      <p className="text-xs text-[var(--ink-muted)]">Only authorized Super Admin wallets can access this dashboard</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center">
                      <Fingerprint className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--midnight-navy)]">SIWE Authentication</p>
                      <p className="text-xs text-[var(--ink-muted)]">Sign-In with Ethereum ensures cryptographic verification</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center">
                      <Shield className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--midnight-navy)]">Privacy Boundary</p>
                      <p className="text-xs text-[var(--ink-muted)]">Report contents and whistleblower identities remain inaccessible</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[var(--accent-wash)] p-4">
                  <p className="text-xs text-[var(--royal-sapphire)]">
                    Super Admin access is restricted to platform-level operations. Individual report data is protected by zero-knowledge architecture.
                  </p>
                </div>
              </div>
            </m.div>
          </div>
      </InnerPageShell>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--canvas-bg)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Super Admin Dashboard
          </h1>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center rounded-full bg-[var(--cobalt-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-primary)]">
              {authState.role}
            </span>
            <span className="text-sm text-[var(--ink-secondary)]">
              {authState.wallet
                ? `${authState.wallet.slice(0, 6)}...${authState.wallet.slice(-4)}`
                : ""}
            </span>
            <button
              onClick={handleLogout}
              className="rounded-md bg-[var(--surface-muted)] px-3 py-1.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--border-hairline)]"
            >
              Logout
            </button>
            <button
              onClick={handleDisconnectWallet}
              className="rounded-md bg-[var(--crimson-soft)] px-3 py-1.5 text-sm font-medium text-[var(--crimson)] hover:opacity-80"
            >
              Disconnect
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-muted)] p-4">
          <p className="text-sm text-[var(--ink-secondary)]">
            <span className="font-medium text-[var(--ink-primary)]">Zero-Knowledge Privacy Boundary:</span>{" "}
            Aggregate platform telemetry only — report titles, contents, messages, and whistleblower identities are inaccessible from Super Admin.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-md bg-[var(--crimson-soft)] p-4 text-[var(--crimson)]">
            {error}
          </div>
        )}

        <div className="mb-6 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
          <h2 className="mb-2 text-sm font-medium text-[var(--ink-muted)]">
            ZKWhisper Contract
          </h2>
          {process.env.NEXT_PUBLIC_ZKWHISPER_ADDRESS && (
            <CopyButton
              text={process.env.NEXT_PUBLIC_ZKWHISPER_ADDRESS}
              label={process.env.NEXT_PUBLIC_ZKWHISPER_ADDRESS}
              size="md"
            />
          )}
        </div>

        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
            Platform Analytics
          </h2>
          <select
            value={analyticsRange}
            onChange={(e) => setAnalyticsRange(e.target.value)}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </select>
        </div>

        {isAnalyticsLoading ? (
          <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : analytics ? (
          <>
            <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                <p className="text-sm text-[var(--ink-muted)]">Total Orgs</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  {analytics.totalOrgs}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                <p className="text-sm text-[var(--ink-muted)]">Active Orgs</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--emerald)]">
                  {analytics.activeOrgs}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                <p className="text-sm text-[var(--ink-muted)]">Paused Orgs</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--amber)]">
                  {analytics.pausedOrgs}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                <p className="text-sm text-[var(--ink-muted)]">Total Reports</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  {analytics.totalReports}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                <p className="text-sm text-[var(--ink-muted)]">Reports (30d)</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--accent-primary)]">
                  {analytics.reportsLast30d}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                <p className="text-sm text-[var(--ink-muted)]">Global Open Invites</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  {analytics.activeInvites}
                </p>
              </div>
            </div>

            {analytics.platformReportTrend && analytics.platformReportTrend.length > 0 && (
              <div className="mb-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-6">
                <h3 className="mb-4 text-sm font-medium text-[var(--ink-secondary)]">
                  Reports Over Time
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={analytics.platformReportTrend}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="reportGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0B63F6" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#0B63F6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: "#64748B", fontSize: 12 }}
                        tickLine={{ stroke: "#E2E8F0" }}
                        axisLine={{ stroke: "#E2E8F0" }}
                        tickFormatter={(value: string) => {
                          const d = new Date(value);
                          return `${d.getMonth() + 1}/${d.getDate()}`;
                        }}
                      />
                      <YAxis
                        tick={{ fill: "#64748B", fontSize: 12 }}
                        tickLine={{ stroke: "#E2E8F0" }}
                        axisLine={{ stroke: "#E2E8F0" }}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--surface)",
                          border: "1px solid var(--border-hairline)",
                          borderRadius: "8px",
                          fontSize: "12px",
                          padding: "8px 12px",
                          boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                        }}
                        labelStyle={{
                          color: "var(--ink-primary)",
                          fontWeight: 500,
                          marginBottom: "4px",
                        }}
                        itemStyle={{
                          color: "var(--ink-secondary)",
                        }}
                        labelFormatter={(label) => {
                          if (typeof label === "string" || typeof label === "number") {
                            const d = new Date(label);
                            return d.toLocaleDateString("en-US", {
                              weekday: "short",
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            });
                          }
                          return String(label);
                        }}
                        formatter={(value) => [
                          `${value}`,
                          "Reports"
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="count"
                        stroke="#0B63F6"
                        strokeWidth={2}
                        fill="url(#reportGradient)"
                        name="Reports"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </>
        ) : null}

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
              Organizations
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Manage registered organizations and their status
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={orgStatusFilter}
              onChange={(e) => setOrgStatusFilter(e.target.value as "All" | "ACTIVE" | "PENDING" | "SUSPENDED")}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
            >
              <option value="All">All Orgs</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING">Pending</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
            <button
              onClick={() => setShowCreateModal(true)}
              className="rounded-md bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Register Organization
            </button>
          </div>
        </div>

        {organizations.length === 0 ? (
          <EmptyState
            variant="card"
            icon={<Building2 className="h-12 w-12" />}
            title="No organizations registered"
            description="Create your first organization to get started with the platform."
            action={
              <button
                onClick={() => setShowCreateModal(true)}
                className="rounded-md bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Register Organization
              </button>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)]">
            <table className="min-w-full divide-y divide-[var(--border-hairline)]">
              <thead className="bg-[var(--surface-muted)]">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Organization
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Domain
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Admin Wallet
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {organizations
                  .filter((org) => orgStatusFilter === "All" || org.status === orgStatusFilter)
                  .map((org) => (
                  <tr key={org.id}>
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="text-sm font-medium text-[var(--ink-primary)]">
                        {org.name}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)]">
                        ID: {org.orgId}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-[var(--ink-secondary)]">
                      {org.domain}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-sm text-[var(--ink-secondary)]">
                          {org.adminWallet.slice(0, 6)}...{org.adminWallet.slice(-4)}
                        </span>
                        <CopyButton text={org.adminWallet} />
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${getStatusBadgeStyles(org.status)}`}
                      >
                        {org.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm">
                      <select
                        value={org.status}
                        onChange={(e) =>
                          handleStatusChange(org.id, e.target.value as OrgStatus)
                        }
                        disabled={updatingOrgId === org.id}
                        className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="PENDING">Pending</option>
                        <option value="ACTIVE">Active</option>
                        <option value="SUSPENDED">Suspended</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-lg bg-[var(--surface)] p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">
              Register Organization
            </h3>

            {createError && (
              <div className="mb-4 rounded-md bg-[var(--crimson-soft)] p-3 text-sm text-[var(--crimson)]">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateOrg} className="space-y-4">
              <div>
                <label
                  htmlFor="org-name"
                  className="mb-1 block text-sm font-medium text-[var(--ink-secondary)]"
                >
                  Organization Name
                </label>
                <input
                  id="org-name"
                  type="text"
                  value={createForm.name}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  required
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
                  placeholder="Acme Corporation"
                />
              </div>

              <div>
                <label
                  htmlFor="org-domain"
                  className="mb-1 block text-sm font-medium text-[var(--ink-secondary)]"
                >
                  Domain
                </label>
                <input
                  id="org-domain"
                  type="text"
                  value={createForm.domain}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, domain: e.target.value }))
                  }
                  required
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
                  placeholder="acme.com"
                />
              </div>

              <div>
                <label
                  htmlFor="org-wallet"
                  className="mb-1 block text-sm font-medium text-[var(--ink-secondary)]"
                >
                  Admin Wallet Address
                </label>
                <input
                  id="org-wallet"
                  type="text"
                  value={createForm.adminWallet}
                  onChange={(e) =>
                    setCreateForm((prev) => ({ ...prev, adminWallet: e.target.value }))
                  }
                  required
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
                  placeholder="0x..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setCreateForm({ name: "", domain: "", adminWallet: "" });
                    setCreateError(null);
                  }}
                  className="rounded-md bg-[var(--surface-muted)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--border-hairline)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="rounded-md bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isCreating ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
