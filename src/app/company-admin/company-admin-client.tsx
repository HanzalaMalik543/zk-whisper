"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  StatusBadge,
  SeverityBadge,
  CopyButton,
  EmptyState,
  Skeleton,
  SkeletonCard,
  SkeletonTable,
} from "@/components/v11";
import { FileText, AlertTriangle, Clock, TrendingUp, MessageSquare, ChevronDown, Lock, Mail, Shield, Fingerprint } from "lucide-react";
import { AnimatePresence, m, Transition } from "framer-motion";
import { InnerPageShell } from "@/components/layout";

const standardTransition: Transition = {
  duration: 0.5,
  ease: [0.22, 1, 0.36, 1] as const,
};

const SEPOLIA_CHAIN_ID = 11155111;
const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7";

type Status = "PENDING" | "UNDER_REVIEW" | "INVESTIGATING" | "RESOLVED" | "DISMISSED";
type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
type OrgStatus = "PENDING" | "ACTIVE" | "SUSPENDED";
type InviteStatus = "ACTIVE" | "USED" | "EXPIRED";
type InvestigationStatus = "PENDING" | "UNDER_REVIEW" | "INVESTIGATING" | "RESOLVED" | "DISMISSED";
type ReportCategory = "FRAUD" | "HARASSMENT" | "SAFETY" | "ETHICS" | "DISCRIMINATION" | "OTHER";
type ReportSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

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
  category: ReportCategory;
  title: string;
  content: string;
  status: InvestigationStatus;
  severity: ReportSeverity;
  submittedAt: string;
  lastActivityAt: string;
  messageCount: number;
}

interface ReportDetail {
  id: string;
  reportNumber: string;
  title: string;
  content: string;
  category: string;
  status: string;
  severity: string;
  submittedAt: string;
  lastActivityAt: string;
}

interface TimelineEntry {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  changedByRole: string;
  publicNote: string | null;
  createdAt: string;
}

interface MessageEntry {
  id: string;
  reportId: string;
  senderRole: string;
  body: string;
  createdAt: string;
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

interface AnalyticsData {
  totalReports: number;
  openReports: number;
  investigatingReports: number;
  resolvedReports: number;
  criticalHighOpen: number;
  avgResolutionHours: number;
  byStatus: { status: InvestigationStatus; count: number }[];
  bySeverity: { severity: ReportSeverity; count: number }[];
  byCategory: { category: ReportCategory; count: number }[];
  dailyTrend: { date: string; count: number }[];
}

interface ReportsResponse {
  items: Report[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const STATUS_COLORS: Record<InvestigationStatus, string> = {
  PENDING: "#475569",
  UNDER_REVIEW: "#D97706",
  INVESTIGATING: "#0B63F6",
  RESOLVED: "#059669",
  DISMISSED: "#64748B",
};

const SEVERITY_COLORS: Record<ReportSeverity, string> = {
  LOW: "#475569",
  MEDIUM: "#D97706",
  HIGH: "#EA580C",
  CRITICAL: "#DC2626",
};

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

const STATUS_OPTIONS: InvestigationStatus[] = ["PENDING", "UNDER_REVIEW", "INVESTIGATING", "RESOLVED", "DISMISSED"];
const SEVERITY_OPTIONS: ReportSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const CATEGORY_OPTIONS: ReportCategory[] = ["FRAUD", "HARASSMENT", "SAFETY", "ETHICS", "DISCRIMINATION", "OTHER"];
type SortOption = "newest" | "severity" | "activity";

const ALLOWED_TRANSITIONS: Record<InvestigationStatus, InvestigationStatus[]> = {
  PENDING: ["UNDER_REVIEW", "INVESTIGATING", "RESOLVED", "DISMISSED"],
  UNDER_REVIEW: ["INVESTIGATING", "RESOLVED", "DISMISSED"],
  INVESTIGATING: ["RESOLVED", "DISMISSED"],
  RESOLVED: ["INVESTIGATING"],
  DISMISSED: ["INVESTIGATING"],
};

const isTransitionAllowed = (from: InvestigationStatus, to: InvestigationStatus): boolean => {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
};

function formatCategory(category: string): string {
  return category.charAt(0) + category.slice(1).toLowerCase().replace(/_/g, " ");
}

function formatStatusLabel(status: InvestigationStatus): string {
  return status
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
}

interface StatusDropdownProps {
  currentStatus: InvestigationStatus;
  onSelect: (status: InvestigationStatus) => void;
  disabled?: boolean;
}

function StatusDropdown({ currentStatus, onSelect, disabled }: StatusDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (status: InvestigationStatus) => {
    if (status !== currentStatus && isTransitionAllowed(currentStatus, status)) {
      onSelect(status);
    }
    setIsOpen(false);
  };

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className="flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] hover:bg-[var(--surface-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50 min-w-[140px] justify-between"
      >
        <span>{formatStatusLabel(currentStatus)}</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence>
        {isOpen && (
          <m.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute right-0 z-50 mt-1 w-56 rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] shadow-lg"
          >
            <div className="py-1">
              <div className="px-3 py-2 text-xs text-[var(--ink-muted)] border-b border-[var(--border-hairline)]">
                Backward status transitions are locked to protect audit integrity
              </div>
              {STATUS_OPTIONS.map((status) => {
                const isCurrent = status === currentStatus;
                const isAllowed = isTransitionAllowed(currentStatus, status);
                const isLocked = !isCurrent && !isAllowed;

                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => handleSelect(status)}
                    disabled={isCurrent || isLocked}
                    className={`flex w-full items-center justify-between px-3 py-2 text-sm transition-colors ${
                      isCurrent
                        ? "bg-[var(--cobalt-soft)] text-[var(--accent-primary)] font-medium cursor-default"
                        : isLocked
                          ? "text-[var(--ink-muted)] cursor-not-allowed"
                          : "text-[var(--ink-primary)] hover:bg-[var(--surface-muted)] cursor-pointer"
                    }`}
                  >
                    <span>{formatStatusLabel(status)}</span>
                    {isLocked && (
                      <span className="flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                        <Lock className="h-3 w-3" />
                        Locked
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface MessageBadgeProps {
  count: number;
  hasUnread: boolean;
  onClick: () => void;
}

function MessageBadge({ count, hasUnread, onClick }: MessageBadgeProps) {
  if (count === 0) return null;

  const label = count === 1 ? "1 msg" : `${count} msgs`;

  if (hasUnread) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        className="relative inline-flex items-center gap-1.5 rounded-full bg-[var(--electric-cyan)]/15 px-2.5 py-1 text-xs font-medium text-[var(--electric-cyan-dark)] ring-1 ring-[var(--electric-cyan)]/40 hover:bg-[var(--electric-cyan)]/25 transition-colors cursor-pointer"
      >
        <MessageSquare className="h-3.5 w-3.5" />
        <span>{label}</span>
        <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--electric-cyan)] opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--electric-cyan)]" />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)] ring-1 ring-[var(--border-hairline)] hover:bg-[var(--surface)] hover:text-[var(--ink-secondary)] transition-colors cursor-pointer"
    >
      <MessageSquare className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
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
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);
  const [isLoadingReports, setIsLoadingReports] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateCount, setGenerateCount] = useState(1);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [updatingReportId, setUpdatingReportId] = useState<string | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [reportDetail, setReportDetail] = useState<ReportDetail | null>(null);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [messages, setMessages] = useState<MessageEntry[]>([]);
  const [chatEnabled, setChatEnabled] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [seenMessageCounts, setSeenMessageCounts] = useState<Record<string, number>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const stored = localStorage.getItem("zkw-seen-messages");
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const markMessagesAsSeen = useCallback((reportId: string, messageCount: number) => {
    setSeenMessageCounts((prev) => {
      const updated = { ...prev, [reportId]: messageCount };
      try {
        localStorage.setItem("zkw-seen-messages", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);


  const [filterSearch, setFilterSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<InvestigationStatus | "">("");
  const [filterSeverity, setFilterSeverity] = useState<ReportSeverity | "">("");
  const [filterCategory, setFilterCategory] = useState<ReportCategory | "">("");
  const [filterSort, setFilterSort] = useState<SortOption>("newest");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalReports, setTotalReports] = useState(0);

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

  const fetchReports = useCallback(async (
    search?: string,
    status?: InvestigationStatus | "",
    severity?: ReportSeverity | "",
    category?: ReportCategory | "",
    sort?: SortOption,
    page?: number
  ): Promise<ReportsResponse> => {
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (status) params.set("status", status);
      if (severity) params.set("severity", severity);
      if (category) params.set("category", category);
      if (sort) params.set("sort", sort);
      if (page) params.set("page", page.toString());
      params.set("limit", "20");

      const response = await fetch(`/api/company-admin/reports?${params.toString()}`);
      if (!response.ok) {
        throw new Error("Failed to fetch reports");
      }
      const data = await response.json();
      return data;
    } catch {
      return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
    }
  }, []);

  const fetchAnalytics = useCallback(async (range: string): Promise<AnalyticsData | null> => {
    try {
      const response = await fetch(`/api/company-admin/analytics?range=${range}`);
      if (!response.ok) {
        throw new Error("Failed to fetch analytics");
      }
      const data = await response.json();
      return data;
    } catch {
      return null;
    }
  }, []);

  const fetchReportDetail = useCallback(async (reportId: string) => {
    setIsLoadingDetail(true);
    setMessageError(null);
    try {
      const response = await fetch(`/api/company-admin/reports/${reportId}/messages`);
      if (!response.ok) {
        throw new Error("Failed to fetch report details");
      }
      const data = await response.json();
      setReportDetail(data.report);
      setTimeline(data.timeline);
      setMessages(data.messages);
      setChatEnabled(data.chatEnabled);
    } catch {
      setMessageError("Failed to load report details");
    } finally {
      setIsLoadingDetail(false);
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
        const [org, inviteList, reportData, analyticsData] = await Promise.all([
          fetchOrganization(),
          fetchInvites(),
          fetchReports(),
          fetchAnalytics("30d"),
        ]);
        if (!isMounted) return;
        setOrganization(org);
        setInvites(inviteList);
        setReports(reportData.items);
        setTotalPages(reportData.totalPages);
        setTotalReports(reportData.total);
        setAnalytics(analyticsData);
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
  }, [checkAuth, fetchOrganization, fetchInvites, fetchReports, fetchAnalytics, checkWalletConnection]);

  useEffect(() => {
    if (!authState.authenticated || authState.role !== "COMPANY_ADMIN") return;
    
    const loadData = async () => {
      setIsLoadingReports(true);
      const data = await fetchReports(filterSearch, filterStatus, filterSeverity, filterCategory, filterSort, currentPage);
      setReports(data.items);
      setTotalPages(data.totalPages);
      setTotalReports(data.total);
      setIsLoadingReports(false);
    };
    
    loadData();
  }, [authState.authenticated, authState.role, filterSearch, filterStatus, filterSeverity, filterCategory, filterSort, currentPage, fetchReports]);

  useEffect(() => {
    if (!authState.authenticated || authState.role !== "COMPANY_ADMIN") return;
    
    const loadData = async () => {
      setIsLoadingAnalytics(true);
      const data = await fetchAnalytics(analyticsRange);
      setAnalytics(data);
      setIsLoadingAnalytics(false);
    };
    
    loadData();
  }, [authState.authenticated, authState.role, analyticsRange, fetchAnalytics]);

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
        // silent
      }
      setAuthState({ authenticated: false, wallet: null, role: null, orgId: null });
      setOrganization(null);
      setInvites([]);
      setReports([]);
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
      // silent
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

      const [org, inviteList, reportData, analyticsData] = await Promise.all([
        fetchOrganization(),
        fetchInvites(),
        fetchReports(),
        fetchAnalytics("30d"),
      ]);
      setOrganization(org);
      setInvites(inviteList);
      setReports(reportData.items);
      setTotalPages(reportData.totalPages);
      setTotalReports(reportData.total);
      setAnalytics(analyticsData);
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

      if (selectedReportId === reportId) {
        await fetchReportDetail(reportId);
      }

      const analyticsData = await fetchAnalytics(analyticsRange);
      setAnalytics(analyticsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update report status");
    } finally {
      setUpdatingReportId(null);
    }
  };

  const handleUpdateReportSeverity = async (reportId: string, newSeverity: ReportSeverity) => {
    setError(null);
    setUpdatingReportId(reportId);

    try {
      const response = await fetch(`/api/company-admin/reports/${reportId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ severity: newSeverity }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Failed to update report severity");
      }

      const data = await response.json();
      setReports((prev) =>
        prev.map((report) =>
          report.id === reportId ? { ...report, severity: data.report.severity } : report
        )
      );

      const analyticsData = await fetchAnalytics(analyticsRange);
      setAnalytics(analyticsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update report severity");
    } finally {
      setUpdatingReportId(null);
    }
  };

  const handleSendMessage = async () => {
    if (!selectedReportId || !newMessage.trim()) return;

    setIsSendingMessage(true);
    setMessageError(null);

    try {
      const response = await fetch(`/api/company-admin/reports/${selectedReportId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: newMessage.trim() }),
      });

      if (response.status === 409) {
        setMessageError("Chat unavailable for legacy v1.0.0 reports");
        return;
      }

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Failed to send message");
      }

      const data = await response.json();
      setMessages((prev) => [...prev, data]);
      setNewMessage("");
    } catch (err) {
      setMessageError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleSelectReport = async (reportId: string) => {
    setSelectedReportId(reportId);
    await fetchReportDetail(reportId);
    const report = reports.find((r) => r.id === reportId);
    if (report && report.messageCount > 0) {
      markMessagesAsSeen(reportId, report.messageCount);
    }
  };

  const handleCloseDetail = () => {
    setSelectedReportId(null);
    setReportDetail(null);
    setTimeline([]);
    setMessages([]);
    setChatEnabled(false);
    setMessageError(null);
    setNewMessage("");
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // silent
    }
    setAuthState({ authenticated: false, wallet: null, role: null, orgId: null });
    setOrganization(null);
    setInvites([]);
    setReports([]);
    setAnalytics(null);
  };

  const closeGenerateModal = () => {
    setShowGenerateModal(false);
    setGenerateCount(1);
    setGenerateError(null);
    setGeneratedCodes([]);
  };

  const handleFilterReset = () => {
    setFilterSearch("");
    setFilterStatus("");
    setFilterSeverity("");
    setFilterCategory("");
    setFilterSort("newest");
    setCurrentPage(1);
  };

  const isReplyDisabled = useMemo(() => {
    if (!reportDetail) return true;
    return reportDetail.status === "RESOLVED" || reportDetail.status === "DISMISSED";
  }, [reportDetail]);

  const hasUnreadReporterMessage = useCallback(
    (reportId: string) => {
      const report = reports.find((r) => r.id === reportId);
      if (!report || report.messageCount === 0) return false;
      const seenCount = seenMessageCounts[reportId] ?? 0;
      return report.messageCount > seenCount;
    },
    [reports, seenMessageCounts]
  );

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--canvas-bg)]">
        <div className="space-y-4 w-full max-w-md px-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (!authState.authenticated || authState.role !== "COMPANY_ADMIN") {
    const isWrongNetwork = walletState.isConnected && walletState.chainId !== SEPOLIA_CHAIN_ID;

    return (
      <InnerPageShell
        eyebrow="Company Administration"
        title="Company Admin Login"
        description="Sign in with your Ethereum wallet to access your organization's whistleblowing dashboard."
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
                  Secure Access
                </h3>

                <div className="space-y-4 mb-6">
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center">
                      <Lock className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--midnight-navy)]">Role-Based Access</p>
                      <p className="text-xs text-[var(--ink-muted)]">Only authorized Company Admin wallets can access reports</p>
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
                      <p className="text-sm font-medium text-[var(--midnight-navy)]">Whistleblower Protection</p>
                      <p className="text-xs text-[var(--ink-muted)]">Zero-knowledge proofs ensure reporter identities stay hidden</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[var(--accent-wash)] p-4">
                  <p className="text-xs text-[var(--royal-sapphire)]">
                    You can review reports and communicate with whistleblowers while their identities remain completely anonymous and protected.
                  </p>
                </div>
              </div>
            </m.div>
          </div>
      </InnerPageShell>
    );
  }

  const statusChartData = analytics?.byStatus
    .filter((item) => item.count > 0)
    .map((item) => ({
      name: formatStatusLabel(item.status),
      value: item.count,
      status: item.status,
    })) ?? [];

  const severityChartData = analytics?.bySeverity
    .filter((item) => item.count > 0)
    .map((item) => ({
      name: item.severity,
      count: item.count,
      severity: item.severity,
    })) ?? [];

  return (
    <div className="min-h-screen bg-[var(--canvas-bg)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Company Admin Dashboard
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
        {error && (
          <div className="mb-6 rounded-md bg-[var(--crimson-soft)] p-4 text-[var(--crimson)]">
            {error}
          </div>
        )}

        {organization && (
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <h2 className="mb-2 text-sm font-medium text-[var(--ink-muted)]">
                Organization
              </h2>
              <p className="text-lg font-semibold text-[var(--ink-primary)]">
                {organization.name}
              </p>
              <p className="text-sm text-[var(--ink-secondary)]">
                {organization.domain}
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <h2 className="mb-2 text-sm font-medium text-[var(--ink-muted)]">
                Status
              </h2>
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-sm font-semibold ${
                  organization.status === "ACTIVE"
                    ? "bg-[var(--emerald-soft)] text-[var(--emerald)]"
                    : organization.status === "PENDING"
                      ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                      : "bg-[var(--crimson-soft)] text-[var(--crimson)]"
                }`}
              >
                {organization.status}
              </span>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
              <h2 className="mb-2 text-sm font-medium text-[var(--ink-muted)]">
                ZKWhisper Contract
              </h2>
              <p className="break-all font-mono text-sm text-[var(--ink-primary)]">
                {process.env.NEXT_PUBLIC_ZKWHISPER_ADDRESS}
              </p>
            </div>
          </div>
        )}

        <div className="mb-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">Analytics Overview</h2>
            <select
              value={analyticsRange}
              onChange={(e) => setAnalyticsRange(e.target.value as "7d" | "30d" | "90d" | "all")}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="all">All time</option>
            </select>
          </div>

          {isLoadingAnalytics ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : analytics ? (
            <>
              <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-[var(--cobalt-soft)] p-2">
                      <FileText className="h-5 w-5 text-[var(--accent-primary)]" />
                    </div>
                    <div>
                      <p className="text-sm text-[var(--ink-muted)]">Total Reports</p>
                      <p className="text-2xl font-bold text-[var(--ink-primary)]">{analytics.totalReports}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-[var(--amber-soft)] p-2">
                      <TrendingUp className="h-5 w-5 text-[var(--amber)]" />
                    </div>
                    <div>
                      <p className="text-sm text-[var(--ink-muted)]">Open Reports</p>
                      <p className="text-2xl font-bold text-[var(--ink-primary)]">{analytics.openReports}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-[var(--crimson-soft)] p-2">
                      <AlertTriangle className="h-5 w-5 text-[var(--crimson)]" />
                    </div>
                    <div>
                      <p className="text-sm text-[var(--ink-muted)]">Critical/High Open</p>
                      <p className="text-2xl font-bold text-[var(--ink-primary)]">{analytics.criticalHighOpen}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-[var(--emerald-soft)] p-2">
                      <Clock className="h-5 w-5 text-[var(--emerald)]" />
                    </div>
                    <div>
                      <p className="text-sm text-[var(--ink-muted)]">Avg Resolution</p>
                      <p className="text-2xl font-bold text-[var(--ink-primary)]">{analytics.avgResolutionHours.toFixed(1)}h</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                  <h3 className="mb-4 text-sm font-medium text-[var(--ink-primary)]">Reports by Status</h3>
                  {statusChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={250}>
                      <PieChart>
                        <Pie
                          data={statusChartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {statusChartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-[250px] items-center justify-center">
                      <p className="text-sm text-[var(--ink-muted)]">No data available</p>
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
                  <h3 className="mb-4 text-sm font-medium text-[var(--ink-primary)]">Reports by Severity</h3>
                  {severityChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={250}>
                      <BarChart data={severityChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                        <XAxis dataKey="name" tick={{ fill: "var(--ink-muted)", fontSize: 12 }} />
                        <YAxis tick={{ fill: "var(--ink-muted)", fontSize: 12 }} />
                        <Tooltip />
                        <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                          {severityChartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={SEVERITY_COLORS[entry.severity]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-[250px] items-center justify-center">
                      <p className="text-sm text-[var(--ink-muted)]">No data available</p>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <EmptyState
              icon={<TrendingUp className="h-12 w-12" />}
              title="No analytics data"
              description="Analytics will appear once reports are submitted"
              variant="card"
            />
          )}
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
            <h2 className="mb-1 text-sm font-medium text-[var(--ink-muted)]">
              Total Invites
            </h2>
            <p className="text-2xl font-bold text-[var(--ink-primary)]">
              {inviteStats.total}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
            <h2 className="mb-1 text-sm font-medium text-[var(--ink-muted)]">
              Used / Joined
            </h2>
            <p className="text-2xl font-bold text-[var(--accent-primary)]">
              {inviteStats.used}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
            <h2 className="mb-1 text-sm font-medium text-[var(--ink-muted)]">
              Unused / Available
            </h2>
            <p className="text-2xl font-bold text-[var(--emerald)]">
              {inviteStats.available}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-4">
            <h2 className="mb-1 text-sm font-medium text-[var(--ink-muted)]">
              Total Reports
            </h2>
            <p className="text-2xl font-bold text-[var(--amber)]">
              {totalReports}
            </p>
          </div>
        </div>

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
              Invite Codes
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Generate and manage employee invite codes
            </p>
          </div>
          <button
            onClick={() => setShowGenerateModal(true)}
            className="rounded-md bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            Generate Invite Codes
          </button>
        </div>

        {invites.length === 0 ? (
          <EmptyState
            icon={<Mail className="h-12 w-12" />}
            title="No invite codes"
            description="Generate invite codes to allow employees to join"
            variant="card"
            action={
              <button
                onClick={() => setShowGenerateModal(true)}
                className="rounded-md bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Generate Invite Codes
              </button>
            }
          />
        ) : (
          <div className="mb-8 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)]">
            <table className="min-w-full divide-y divide-[var(--border-hairline)]">
              <thead className="bg-[var(--surface-muted)]">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Code ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Created
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Expires
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {invites.map((invite) => (
                  <tr key={invite.id}>
                    <td className="whitespace-nowrap px-6 py-4 font-mono text-sm text-[var(--ink-secondary)]">
                      {invite.id.slice(0, 8)}...{invite.id.slice(-8)}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                          invite.status === "ACTIVE"
                            ? "bg-[var(--emerald-soft)] text-[var(--emerald)]"
                            : invite.status === "USED"
                              ? "bg-[var(--cobalt-soft)] text-[var(--accent-primary)]"
                              : "bg-[var(--slate-status-soft)] text-[var(--slate-status)]"
                        }`}
                      >
                        {invite.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-[var(--ink-secondary)]">
                      {new Date(invite.createdAt).toLocaleDateString()}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-[var(--ink-secondary)]">
                      {invite.expiresAt
                        ? new Date(invite.expiresAt).toLocaleDateString()
                        : "Never"}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm">
                      {invite.status === "ACTIVE" && (
                        <button
                          onClick={() => handleRevokeInvite(invite.id)}
                          disabled={revokingId === invite.id}
                          className="text-[var(--crimson)] hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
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
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
                Submitted Reports
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                Review and manage anonymous reports from employees
              </p>
            </div>
          </div>

          <div className="mb-4 flex flex-wrap gap-3">
            <input
              type="text"
              placeholder="Search by title or report number..."
              value={filterSearch}
              onChange={(e) => {
                setFilterSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="flex-1 min-w-[200px] rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
            />
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value as InvestigationStatus | "");
                setCurrentPage(1);
              }}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
            >
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {formatStatusLabel(status)}
                </option>
              ))}
            </select>
            <select
              value={filterSeverity}
              onChange={(e) => {
                setFilterSeverity(e.target.value as ReportSeverity | "");
                setCurrentPage(1);
              }}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
            >
              <option value="">All Severities</option>
              {SEVERITY_OPTIONS.map((severity) => (
                <option key={severity} value={severity}>
                  {severity}
                </option>
              ))}
            </select>
            <select
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value as ReportCategory | "");
                setCurrentPage(1);
              }}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
            >
              <option value="">All Categories</option>
              {CATEGORY_OPTIONS.map((category) => (
                <option key={category} value={category}>
                  {formatCategory(category)}
                </option>
              ))}
            </select>
            <select
              value={filterSort}
              onChange={(e) => {
                setFilterSort(e.target.value as SortOption);
                setCurrentPage(1);
              }}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
            >
              <option value="newest">Newest First</option>
              <option value="severity">By Severity</option>
              <option value="activity">By Activity</option>
            </select>
            <button
              onClick={handleFilterReset}
              className="rounded-md bg-[var(--surface-muted)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--border-hairline)]"
            >
              Reset
            </button>
          </div>
        </div>

        {isLoadingReports ? (
          <SkeletonTable rows={5} />
        ) : reports.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-12 w-12" />}
            title="No reports found"
            description={filterSearch || filterStatus || filterSeverity || filterCategory ? "Try adjusting your filters" : "Reports will appear here once submitted by employees"}
            variant="card"
          />
        ) : (
          <>
            <div className="space-y-4">
              {reports.map((report) => (
                <div
                  key={report.id}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:border-[var(--accent-hairline)] transition-colors"
                >
                  <div className="flex items-start justify-between p-4">
                    <div className="flex-1 cursor-pointer" onClick={() => handleSelectReport(report.id)}>
                      <div className="mb-2 flex items-center gap-3 flex-wrap">
                        <span className="font-mono text-xs text-[var(--ink-muted)]">#{report.reportNumber}</span>
                        <span className="rounded-md bg-[var(--surface-muted)] px-2 py-1 text-xs font-medium text-[var(--ink-secondary)]">
                          {formatCategory(report.category)}
                        </span>
                        <StatusBadge status={report.status as Status} />
                        <SeverityBadge severity={report.severity as Severity} />
                        <span className="text-xs text-[var(--ink-muted)]">
                          {new Date(report.submittedAt).toLocaleDateString()}
                        </span>
                        <MessageBadge
                          count={report.messageCount}
                          hasUnread={hasUnreadReporterMessage(report.id)}
                          onClick={() => handleSelectReport(report.id)}
                        />
                      </div>
                      <h3 className="mb-1 font-medium text-[var(--ink-primary)]">
                        {report.title}
                      </h3>
                      <p className="text-sm text-[var(--ink-secondary)]">
                        {report.content.length > 150
                          ? `${report.content.slice(0, 150)}...`
                          : report.content}
                      </p>
                    </div>
                    <div className="ml-4 flex flex-col gap-2">
                      <StatusDropdown
                        currentStatus={report.status}
                        onSelect={(status) => handleUpdateReportStatus(report.id, status)}
                        disabled={updatingReportId === report.id}
                      />
                      <select
                        value={report.severity}
                        onChange={(e) =>
                          handleUpdateReportSeverity(report.id, e.target.value as ReportSeverity)
                        }
                        disabled={updatingReportId === report.id}
                        className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {SEVERITY_OPTIONS.map((severity) => (
                          <option key={severity} value={severity}>
                            {severity}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-6 flex items-center justify-between">
                <p className="text-sm text-[var(--ink-muted)]">
                  Showing {((currentPage - 1) * 20) + 1} - {Math.min(currentPage * 20, totalReports)} of {totalReports} reports
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="rounded-md bg-[var(--surface-muted)] px-3 py-1.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--border-hairline)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <span className="flex items-center px-3 text-sm text-[var(--ink-secondary)]">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="rounded-md bg-[var(--surface-muted)] px-3 py-1.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--border-hairline)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-lg bg-[var(--surface)] p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold text-[var(--ink-primary)]">
              Generate Invite Codes
            </h3>

            {generateError && (
              <div className="mb-4 rounded-md bg-[var(--crimson-soft)] p-3 text-sm text-[var(--crimson)]">
                {generateError}
              </div>
            )}

            {generatedCodes.length > 0 ? (
              <div className="space-y-4">
                <div className="rounded-md bg-[var(--emerald-soft)] p-3 text-sm text-[var(--emerald)]">
                  Codes generated successfully! Copy them now - they will not be shown again.
                </div>
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {generatedCodes.map((code, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between rounded-md bg-[var(--surface-muted)] p-3"
                    >
                      <code className="font-mono text-sm text-[var(--ink-primary)]">
                        {code}
                      </code>
                      <CopyButton text={code} label="Copy" />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    onClick={closeGenerateModal}
                    className="rounded-md bg-[var(--surface-muted)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--border-hairline)]"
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
                    className="mb-1 block text-sm font-medium text-[var(--ink-secondary)]"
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
                    className="w-full rounded-md border border-[var(--border-hairline)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeGenerateModal}
                    className="rounded-md bg-[var(--surface-muted)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--border-hairline)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isGenerating}
                    className="rounded-md bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isGenerating ? "Generating..." : "Generate"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {selectedReportId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-lg bg-[var(--surface)] shadow-xl flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] p-4">
              <h3 className="text-lg font-semibold text-[var(--ink-primary)]">
                Report Details
              </h3>
              <button
                onClick={handleCloseDetail}
                className="rounded-md p-1 hover:bg-[var(--surface-muted)]"
              >
                <span className="text-[var(--ink-muted)]">✕</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {isLoadingDetail ? (
                <div className="space-y-4">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-40 w-full" />
                </div>
              ) : reportDetail ? (
                <>
                  <div className="mb-4 flex items-center gap-3 flex-wrap">
                    <span className="font-mono text-sm text-[var(--ink-muted)]">
                      #{reportDetail.reportNumber}
                    </span>
                    <span className="rounded-md bg-[var(--surface-muted)] px-2 py-1 text-xs font-medium text-[var(--ink-secondary)]">
                      {formatCategory(reportDetail.category)}
                    </span>
                    <StatusBadge status={reportDetail.status as Status} />
                    <SeverityBadge severity={reportDetail.severity as Severity} />
                  </div>

                  <h4 className="mb-2 text-lg font-medium text-[var(--ink-primary)]">
                    {reportDetail.title}
                  </h4>

                  <div className="mb-4 rounded-md bg-[var(--surface-muted)] p-4">
                    <p className="text-sm text-[var(--ink-secondary)] whitespace-pre-wrap">
                      {reportDetail.content}
                    </p>
                  </div>

                  <div className="mb-2 text-xs text-[var(--ink-muted)]">
                    Submitted: {new Date(reportDetail.submittedAt).toLocaleString()}
                  </div>

                  {timeline.length > 0 && (
                    <div className="mb-4">
                      <h5 className="mb-2 text-sm font-medium text-[var(--ink-primary)]">Status History</h5>
                      <div className="space-y-2">
                        {timeline.map((entry) => (
                          <div key={entry.id} className="flex items-start gap-2 text-sm">
                            <span className="text-[var(--ink-muted)]">
                              {new Date(entry.createdAt).toLocaleString()}
                            </span>
                            <span className="text-[var(--ink-secondary)]">
                              {entry.fromStatus ? `${entry.fromStatus} → ${entry.toStatus}` : entry.toStatus}
                            </span>
                            <span className="text-[var(--ink-muted)]">by {entry.changedByRole}</span>
                            {entry.publicNote && (
                              <span className="text-[var(--ink-secondary)] italic">&ldquo;{entry.publicNote}&rdquo;</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mb-4">
                    <h5 className="mb-2 text-sm font-medium text-[var(--ink-primary)]">Messages</h5>
                    {!chatEnabled && (
                      <div className="mb-2 rounded-md bg-[var(--amber-soft)] p-3 text-sm text-[var(--amber)]">
                        Chat unavailable for legacy v1.0.0 reports
                      </div>
                    )}
                    {messages.length === 0 ? (
                      <p className="text-sm text-[var(--ink-muted)]">No messages yet</p>
                    ) : (
                      <div className="space-y-3 max-h-60 overflow-y-auto">
                        {messages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`rounded-md p-3 ${
                              msg.senderRole === "COMPANY_ADMIN"
                                ? "bg-[var(--cobalt-soft)] ml-8"
                                : "bg-[var(--surface-muted)] mr-8"
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                              <span>{msg.senderRole === "COMPANY_ADMIN" ? "Admin" : "Reporter"}</span>
                              <span>{new Date(msg.createdAt).toLocaleString()}</span>
                            </div>
                            <p className="text-sm text-[var(--ink-primary)] whitespace-pre-wrap">{msg.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {messageError && (
                    <div className="mb-2 rounded-md bg-[var(--crimson-soft)] p-3 text-sm text-[var(--crimson)]">
                      {messageError}
                    </div>
                  )}

                  {chatEnabled && (
                    <div className="flex gap-2">
                      <textarea
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder={isReplyDisabled ? "Cannot reply to resolved/dismissed reports" : "Type your message..."}
                        disabled={isReplyDisabled || isSendingMessage}
                        className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50 resize-none"
                        rows={2}
                      />
                      <button
                        onClick={handleSendMessage}
                        disabled={isReplyDisabled || isSendingMessage || !newMessage.trim()}
                        className="rounded-md bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isSendingMessage ? "Sending..." : "Send"}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[var(--ink-muted)]">Failed to load report details</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
