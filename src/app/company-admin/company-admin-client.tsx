"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const SEPOLIA_CHAIN_ID = 11155111;
const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7";

type OrgStatus = "PENDING" | "ACTIVE" | "SUSPENDED";
type InviteStatus = "ACTIVE" | "USED" | "EXPIRED";
type InvestigationStatus = "PENDING" | "INVESTIGATING" | "RESOLVED" | "DISMISSED";

interface Organization {
  id: string;
  orgId: string;
  name: string;
  domain: string;
  status: OrgStatus;
  createdAt: string;
}

interface InviteCode {
  id: string;
  code?: string;
  isUsed: boolean;
  expiresAt: string | null;
  createdAt: string;
  status: InviteStatus;
}

interface Report {
  id: string;
  reportNumber: string;
  category: string;
  title: string;
  content: string;
  status: InvestigationStatus;
  submittedAt: string;
}

interface AuthState {
  authenticated: boolean;
  wallet: string | null;
  role: string | null;
  orgId: string | null;
}

interface WalletState {
  isConnected: boolean;
  address: string | null;
  chainId: number | null;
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

const STATUS_OPTIONS: InvestigationStatus[] = ["PENDING", "INVESTIGATING", "RESOLVED", "DISMISSED"];

function getStatusBadgeClasses(status: InvestigationStatus): string {
  switch (status) {
    case "PENDING":
      return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400";
    case "INVESTIGATING":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400";
    case "RESOLVED":
      return "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400";
    case "DISMISSED":
      return "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-400";
    default:
      return "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-400";
  }
}

function formatCategory(category: string): string {
  return category.charAt(0) + category.slice(1).toLowerCase().replace(/_/g, " ");
}
export default function CompanyAdminClient() {
  const [authState, setAuthState] = useState<AuthState>({
    authenticated: false,
    wallet: null,
    role: null,
    orgId: null,
  });
  const [walletState, setWalletState] = useState<WalletState>({
    isConnected: false,
    address: null,
    chainId: null,
  });
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [invites, setInvites] = useState<InviteCode[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateCount, setGenerateCount] = useState(1);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [updatingReportId, setUpdatingReportId] = useState<string | null>(null);
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);

  const inviteStats = useMemo(() => {
    const total = invites.length;
    const used = invites.filter((inv) => inv.status === "USED").length;
    const available = invites.filter((inv) => inv.status === "ACTIVE").length;
    return { total, used, available };
  }, [invites]);

  const checkAuth = useCallback(async (): Promise<AuthState> => {
    try {
      const response = await fetch("/api/auth/me");
      if (!response.ok) {
        return { authenticated: false, wallet: null, role: null, orgId: null };
      }
      const data = await response.json();
      return {
        authenticated: data.authenticated,
        wallet: data.wallet ?? null,
        role: data.role ?? null,
        orgId: data.orgId ?? null,
      };
    } catch {
      return { authenticated: false, wallet: null, role: null, orgId: null };
    }
  }, []);

  const fetchOrganization = useCallback(async (): Promise<Organization | null> => {
    try {
      const response = await fetch("/api/company-admin/org");
      if (!response.ok) {
        throw new Error("Failed to fetch organization");
      }
      const data = await response.json();
      return data.organization ?? null;
    } catch {
      return null;
    }
  }, []);

  const fetchInvites = useCallback(async (): Promise<InviteCode[]> => {
    try {
      const response = await fetch("/api/company-admin/invites");
      if (!response.ok) {
        throw new Error("Failed to fetch invites");
      }
      const data = await response.json();
      return data.invites ?? [];
    } catch {
      return [];
    }
  }, []);

  const fetchReports = useCallback(async (): Promise<Report[]> => {
    try {
      const response = await fetch("/api/company-admin/reports");
      if (!response.ok) {
        throw new Error("Failed to fetch reports");
      }
      const data = await response.json();
      return data.reports ?? [];
    } catch {
      return [];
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

      if (auth.authenticated && auth.role === "COMPANY_ADMIN") {
        setAuthState(auth);
        const [org, inviteList, reportList] = await Promise.all([
          fetchOrganization(),
          fetchInvites(),
          fetchReports(),
        ]);
        if (!isMounted) return;
        setOrganization(org);
        setInvites(inviteList);
        setReports(reportList);
        setIsLoading(false);
        return;
      }

      setAuthState({ authenticated: false, wallet: null, role: null, orgId: null });

      const wallet = await checkWalletConnection();
      if (!isMounted) return;
      setWalletState(wallet);
      setIsLoading(false);
    }

    initialize();

    return () => {
      isMounted = false;
    };
  }, [checkAuth, fetchOrganization, fetchInvites, fetchReports, checkWalletConnection]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.ethereum) return;

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      if (accounts.length === 0) {
        setWalletState({ isConnected: false, address: null, chainId: null });
        setAuthState({ authenticated: false, wallet: null, role: null, orgId: null });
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
      setAuthState({ authenticated: false, wallet: null, role: null, orgId: null });
      setOrganization(null);
      setInvites([]);
      setReports([]);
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

      if (authData.role !== "COMPANY_ADMIN") {
        setError("This wallet is not authorized as a Company Admin");
        return;
      }

      setAuthState({
        authenticated: true,
        wallet: authData.wallet,
        role: authData.role,
        orgId: authData.orgId,
      });

      const [org, inviteList, reportList] = await Promise.all([
          fetchOrganization(),
          fetchInvites(),
          fetchReports(),
        ]);
      setOrganization(org);
      setInvites(inviteList);
      setReports(reportList);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign in failed";
      setError(message);
    } finally {
      setIsSigning(false);
    }
  };

  const handleGenerateInvites = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerateError(null);
    setIsGenerating(true);
    setGeneratedCodes([]);

    try {
      const response = await fetch("/api/company-admin/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count: generateCount }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to generate invite codes");
      }

      const codes = data.invites.map((inv: { code: string }) => inv.code);
      setGeneratedCodes(codes);

      const newInvites = data.invites.map((inv: { id: string; code: string; expiresAt: string | null; createdAt: string; status: InviteStatus }) => ({
        id: inv.id,
        isUsed: false,
        expiresAt: inv.expiresAt,
        createdAt: inv.createdAt,
        status: inv.status,
      }));

      setInvites((prev) => [...newInvites, ...prev]);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : "Failed to generate invite codes");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyCode = async (code: string, index: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      setError("Failed to copy to clipboard");
    }
  };

  const handleRevokeInvite = async (id: string) => {
    setError(null);
    setRevokingId(id);

    try {
      const response = await fetch(`/api/company-admin/invites/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Failed to revoke invite");
      }

      setInvites((prev) => prev.filter((inv) => inv.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke invite");
    } finally {
      setRevokingId(null);
    }
  };

  const handleUpdateReportStatus = async (reportId: string, newStatus: InvestigationStatus) => {
    setError(null);
    setUpdatingReportId(reportId);

    try {
      const response = await fetch(`/api/company-admin/reports/${reportId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Failed to update report status");
      }

      const data = await response.json();
      setReports((prev) =>
        prev.map((report) =>
          report.id === reportId ? { ...report, status: data.report.status } : report
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update report status");
    } finally {
      setUpdatingReportId(null);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      //
    }
    setAuthState({ authenticated: false, wallet: null, role: null, orgId: null });
    setOrganization(null);
    setInvites([]);
    setReports([]);
  };

  const closeGenerateModal = () => {
    setShowGenerateModal(false);
    setGenerateCount(1);
    setGenerateError(null);
    setGeneratedCodes([]);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-900">
        <div className="text-zinc-600 dark:text-zinc-400">Loading...</div>
      </div>
    );
  }

  if (!authState.authenticated || authState.role !== "COMPANY_ADMIN") {
    const isWrongNetwork = walletState.isConnected && walletState.chainId !== SEPOLIA_CHAIN_ID;

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900">
        <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h1 className="mb-2 text-center text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Company Admin Login
          </h1>
          <p className="mb-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
            Sign in with your Ethereum wallet
          </p>

          {error && (
            <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="space-y-4">
            {!walletState.isConnected && (
              <button
                onClick={handleConnectWallet}
                disabled={isConnecting}
                className="w-full rounded-md bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isConnecting ? "Connecting..." : "Connect MetaMask"}
              </button>
            )}

            {walletState.isConnected && isWrongNetwork && (
              <div className="space-y-3">
                <div className="rounded-md bg-yellow-50 p-3 text-sm text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400">
                  Please switch to Sepolia network (Chain ID: {SEPOLIA_CHAIN_ID})
                </div>
                <button
                  onClick={handleSwitchNetwork}
                  disabled={isSwitchingNetwork}
                  className="w-full rounded-md bg-yellow-600 px-4 py-2.5 font-medium text-white hover:bg-yellow-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSwitchingNetwork ? "Switching..." : "Switch to Sepolia"}
                </button>
                <button
                  onClick={handleDisconnectWallet}
                  className="w-full rounded-md bg-zinc-200 px-4 py-2.5 font-medium text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
                >
                  Disconnect
                </button>
              </div>
            )}

            {walletState.isConnected && !isWrongNetwork && (
              <div className="space-y-3">
                <div className="rounded-md bg-zinc-100 p-3 dark:bg-zinc-800">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Connected Wallet</p>
                  <p className="font-mono text-sm text-zinc-900 dark:text-zinc-100">
                    {walletState.address?.slice(0, 6)}...{walletState.address?.slice(-4)}
                  </p>
                </div>
                <button
                  onClick={handleSignIn}
                  disabled={isSigning}
                  className="w-full rounded-md bg-green-600 px-4 py-2.5 font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSigning ? "Signing..." : "Sign In with Ethereum"}
                </button>
                <button
                  onClick={handleDisconnectWallet}
                  className="w-full rounded-md bg-zinc-200 px-4 py-2.5 font-medium text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
                >
                  Disconnect
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
            Company Admin Dashboard
          </h1>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/20 dark:text-blue-400">
              {authState.role}
            </span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {authState.wallet
                ? `${authState.wallet.slice(0, 6)}...${authState.wallet.slice(-4)}`
                : ""}
            </span>
            <button
              onClick={handleLogout}
              className="rounded-md bg-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Logout
            </button>
            <button
              onClick={handleDisconnectWallet}
              className="rounded-md bg-red-100 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-200 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/30"
            >
              Disconnect
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-6 rounded-md bg-red-50 p-4 text-red-800 dark:bg-red-900/20 dark:text-red-400">
            {error}
          </div>
        )}

        {organization && (
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <h2 className="mb-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">
                Organization
              </h2>
              <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {organization.name}
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {organization.domain}
              </p>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <h2 className="mb-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">
                Status
              </h2>
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-sm font-semibold ${
                  organization.status === "ACTIVE"
                    ? "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400"
                    : organization.status === "PENDING"
                      ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400"
                      : "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400"
                }`}
              >
                {organization.status}
              </span>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <h2 className="mb-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">
                ZKWhisper Contract
              </h2>
              <p className="break-all font-mono text-sm text-zinc-900 dark:text-zinc-100">
                {process.env.NEXT_PUBLIC_ZKWHISPER_ADDRESS}
              </p>
            </div>
          </div>
        )}

        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="mb-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
              Total Invites
            </h2>
            <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              {inviteStats.total}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="mb-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
              Used / Joined
            </h2>
            <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">
              {inviteStats.used}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="mb-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
              Unused / Available
            </h2>
            <p className="text-2xl font-bold text-green-600 dark:text-green-400">
              {inviteStats.available}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="mb-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
              Total Reports
            </h2>
            <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">
              {reports.length}
            </p>
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              Invite Codes
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Generate and manage employee invite codes
            </p>
          </div>
          <button
            onClick={() => setShowGenerateModal(true)}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Generate Invite Codes
          </button>
        </div>

        {invites.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-zinc-600 dark:text-zinc-400">
              No invite codes generated yet.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
            <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800">
              <thead className="bg-zinc-50 dark:bg-zinc-900">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Code ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Created
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Expires
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {invites.map((invite) => (
                  <tr key={invite.id}>
                    <td className="whitespace-nowrap px-6 py-4 font-mono text-sm text-zinc-600 dark:text-zinc-400">
                      {invite.id.slice(0, 8)}...{invite.id.slice(-8)}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                          invite.status === "ACTIVE"
                            ? "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400"
                            : invite.status === "USED"
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400"
                              : "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        {invite.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-zinc-600 dark:text-zinc-400">
                      {new Date(invite.createdAt).toLocaleDateString()}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-zinc-600 dark:text-zinc-400">
                      {invite.expiresAt
                        ? new Date(invite.expiresAt).toLocaleDateString()
                        : "Never"}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm">
                      {invite.status === "ACTIVE" && (
                        <button
                          onClick={() => handleRevokeInvite(invite.id)}
                          disabled={revokingId === invite.id}
                          className="text-red-600 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 dark:hover:text-red-300"
                        >
                          {revokingId === invite.id ? "Revoking..." : "Revoke"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mb-6">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            Submitted Reports
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Review and manage anonymous reports from employees
          </p>
        </div>

        {reports.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-zinc-600 dark:text-zinc-400">
              No reports submitted yet.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {reports.map((report) => (
              <div
                key={report.id}
                className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div className="flex items-start justify-between p-4">
                  <div className="flex-1">
                    <div className="mb-2 flex items-center gap-3">
                      <span className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {formatCategory(report.category)}
                      </span>
                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${getStatusBadgeClasses(report.status)}`}>
                        {report.status}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {new Date(report.submittedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="mb-1 font-medium text-zinc-900 dark:text-zinc-100">
                      {report.title}
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">
                      {expandedReportId === report.id
                        ? report.content
                        : report.content.length > 150
                          ? `${report.content.slice(0, 150)}...`
                          : report.content}
                    </p>
                    {report.content.length > 150 && (
                      <button
                        onClick={() =>
                          setExpandedReportId(expandedReportId === report.id ? null : report.id)
                        }
                        className="mt-1 text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                      >
                        {expandedReportId === report.id ? "Show less" : "Show more"}
                      </button>
                    )}
                  </div>
                  <div className="ml-4">
                    <select
                      value={report.status}
                      onChange={(e) =>
                        handleUpdateReportStatus(report.id, e.target.value as InvestigationStatus)
                      }
                      disabled={updatingReportId === report.id}
                      className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    >
                      {STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-zinc-900">
            <h3 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              Generate Invite Codes
            </h3>

            {generateError && (
              <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-400">
                {generateError}
              </div>
            )}

            {generatedCodes.length > 0 ? (
              <div className="space-y-4">
                <div className="rounded-md bg-green-50 p-3 text-sm text-green-800 dark:bg-green-900/20 dark:text-green-400">
                  Codes generated successfully! Copy them now - they will not be shown again.
                </div>
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {generatedCodes.map((code, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between rounded-md bg-zinc-100 p-3 dark:bg-zinc-800"
                    >
                      <code className="font-mono text-sm text-zinc-900 dark:text-zinc-100">
                        {code}
                      </code>
                      <button
                        onClick={() => handleCopyCode(code, index)}
                        className="ml-2 rounded-md bg-zinc-200 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-600"
                      >
                        {copiedIndex === index ? "Copied!" : "Copy"}
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    onClick={closeGenerateModal}
                    className="rounded-md bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleGenerateInvites} className="space-y-4">
                <div>
                  <label
                    htmlFor="invite-count"
                    className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Number of Codes (1-20)
                  </label>
                  <input
                    id="invite-count"
                    type="number"
                    min={1}
                    max={20}
                    value={generateCount}
                    onChange={(e) => setGenerateCount(Math.min(20, Math.max(1, parseInt(e.target.value) || 1)))}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeGenerateModal}
                    className="rounded-md bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isGenerating}
                    className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isGenerating ? "Generating..." : "Generate"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
