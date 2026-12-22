"use client";

import { useCallback, useEffect, useState } from "react";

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
  const [isLoading, setIsLoading] = useState(true);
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
        const orgs = await fetchOrganizations();
        if (!isMounted) return;
        setOrganizations(orgs);
        setIsLoading(false);
        return;
      }

      setAuthState({ authenticated: false, wallet: null, role: null });

      const wallet = await checkWalletConnection();
      if (!isMounted) return;
      setWalletState(wallet);
      setIsLoading(false);
    }

    initialize();

    return () => {
      isMounted = false;
    };
  }, [checkAuth, fetchOrganizations, checkWalletConnection]);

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

      const orgs = await fetchOrganizations();
      setOrganizations(orgs);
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
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-900">
        <div className="text-zinc-600 dark:text-zinc-400">Loading...</div>
      </div>
    );
  }

  if (!authState.authenticated || authState.role !== "SUPER_ADMIN") {
    const isWrongNetwork = walletState.isConnected && walletState.chainId !== SEPOLIA_CHAIN_ID;

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900">
        <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h1 className="mb-2 text-center text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Super Admin Login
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
            Super Admin Dashboard
          </h1>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-medium text-purple-800 dark:bg-purple-900/20 dark:text-purple-400">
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

        <div className="mb-6 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="mb-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            ZKWhisper Contract
          </h2>
          <p className="break-all font-mono text-sm text-zinc-900 dark:text-zinc-100">
            {process.env.NEXT_PUBLIC_ZKWHISPER_ADDRESS}
          </p>
        </div>

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              Organizations
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Manage registered organizations and their status
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Register Organization
          </button>
        </div>

        {organizations.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-zinc-600 dark:text-zinc-400">
              No organizations registered yet.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
            <table className="min-w-full divide-y divide-zinc-200 dark:divide-zinc-800">
              <thead className="bg-zinc-50 dark:bg-zinc-900">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Organization
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Domain
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Admin Wallet
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {organizations.map((org) => (
                  <tr key={org.id}>
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {org.name}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        ID: {org.orgId}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-zinc-600 dark:text-zinc-400">
                      {org.domain}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-mono text-zinc-600 dark:text-zinc-400">
                      {org.adminWallet.slice(0, 6)}...{org.adminWallet.slice(-4)}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                          org.status === "ACTIVE"
                            ? "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400"
                            : org.status === "PENDING"
                              ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400"
                              : "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400"
                        }`}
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
                        className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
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
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-zinc-900">
            <h3 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              Register Organization
            </h3>

            {createError && (
              <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-400">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateOrg} className="space-y-4">
              <div>
                <label
                  htmlFor="org-name"
                  className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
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
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
                  placeholder="Acme Corporation"
                />
              </div>

              <div>
                <label
                  htmlFor="org-domain"
                  className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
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
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
                  placeholder="acme.com"
                />
              </div>

              <div>
                <label
                  htmlFor="org-wallet"
                  className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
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
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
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
                  className="rounded-md bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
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
