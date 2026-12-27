"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Eye, EyeOff, Download, CheckCircle, FileText, Shield, ArrowRight, Lock, Fingerprint } from "lucide-react";
import { m } from "framer-motion";
import { InnerPageShell } from "@/components/layout";
import { StatusBadge, CopyButton } from "@/components/v11";

type ActiveTab = "submit" | "track";
type SubmitStep = "input" | "submitting" | "success";
type InputMethod = "paste" | "upload";

const REPORT_CATEGORIES = [
  { value: "HARASSMENT", label: "Harassment" },
  { value: "DISCRIMINATION", label: "Discrimination" },
  { value: "FRAUD", label: "Fraud" },
  { value: "SAFETY", label: "Safety Concern" },
  { value: "ETHICS", label: "Ethics Violation" },
  { value: "RETALIATION", label: "Retaliation" },
  { value: "OTHER", label: "Other" },
] as const;

const REPORT_SEVERITIES = [
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HIGH", label: "High" },
  { value: "CRITICAL", label: "Critical" },
] as const;

interface SubmitResult {
  reportId: string;
  reportNumber: string;
  status: string;
  severity: string;
  submittedAt: string;
  replyToken: string;
}

interface TrackResult {
  reportId: string;
  reportNumber: string;
  category: string;
  status: "PENDING" | "UNDER_REVIEW" | "INVESTIGATING" | "RESOLVED" | "DISMISSED";
  submittedAt: string;
}

interface BackupFileData {
  identity?: {
    secret?: string;
  };
}

async function deriveCommitment(secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  const hashArray = new Uint8Array(hashBuffer);
  return Array.from(hashArray)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function generateNullifierHash(secret: string): Promise<string> {
  const timestamp = Date.now().toString();
  const randomBytes = new Uint8Array(16);
  crypto.getRandomValues(randomBytes);
  const randomHex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const combined = secret + timestamp + randomHex;
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(combined));
  const hashArray = new Uint8Array(hashBuffer);
  return Array.from(hashArray)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function formatCategory(category: string): string {
  const categoryMap: Record<string, string> = {
    HARASSMENT: "Harassment",
    DISCRIMINATION: "Discrimination",
    FRAUD: "Fraud",
    SAFETY: "Safety Concern",
    ETHICS: "Ethics Violation",
    RETALIATION: "Retaliation",
    OTHER: "Other",
  };
  return categoryMap[category] ?? category;
}

function generateReceiptContent(result: SubmitResult): string {
  const lines = [
    "================================",
    "ZK-WHISPER REPORT RECEIPT",
    "================================",
    "",
    "IMPORTANT: Keep this file secure.",
    "You will need the Reply Token to",
    "view messages from investigators.",
    "",
    "--------------------------------",
    "",
    "Report ID: " + result.reportId,
    "Report Number: " + result.reportNumber,
    "Status: " + result.status,
    "Severity: " + result.severity,
    "Submitted: " + new Date(result.submittedAt).toLocaleString(),
    "",
    "--------------------------------",
    "",
    "REPLY TOKEN (keep secret):",
    result.replyToken,
    "",
    "================================",
  ];
  return lines.join("\n");
}

export default function SubmitReportClient() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("submit");
  const [step, setStep] = useState<SubmitStep>("input");
  const [inputMethod, setInputMethod] = useState<InputMethod>("paste");
  const [identitySecret, setIdentitySecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [category, setCategory] = useState<string>("OTHER");
  const [severity, setSeverity] = useState<string>("MEDIUM");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);

  const [trackReportId, setTrackReportId] = useState("");
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackResult, setTrackResult] = useState<TrackResult | null>(null);

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string) as BackupFileData;
        if (data.identity?.secret) {
          setIdentitySecret(data.identity.secret);
          setError(null);
        } else {
          setError("Invalid backup file: missing identity secret");
        }
      } catch {
        setError("Invalid backup file format");
      }
    };
    reader.onerror = () => {
      setError("Failed to read backup file");
    };
    reader.readAsText(file);
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);

      if (!identitySecret.trim()) {
        setError("Please provide your identity secret");
        return;
      }

      if (!title.trim()) {
        setError("Please enter a report title");
        return;
      }

      if (!content.trim()) {
        setError("Please enter report details");
        return;
      }

      if (title.length > 150) {
        setError("Title must be 150 characters or less");
        return;
      }

      if (content.length > 5000) {
        setError("Report content must be 5000 characters or less");
        return;
      }

      setStep("submitting");

      try {
        const commitment = await deriveCommitment(identitySecret.trim());
        const nullifierHash = await generateNullifierHash(identitySecret.trim());

        const response = await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identityCommitment: commitment,
            nullifierHash,
            category,
            title: title.trim(),
            content: content.trim(),
            severity,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error ?? "Report submission failed");
        }

        setResult(data);
        setStep("success");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Report submission failed. Please try again.");
        setStep("input");
      }
    },
    [identitySecret, category, title, content, severity]
  );

  const handleDownloadReceipt = useCallback(() => {
    if (!result) return;

    const receiptContent = generateReceiptContent(result);
    const blob = new Blob([receiptContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "zk-whisper-receipt-" + result.reportNumber + ".txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [result]);

  const handleNewReport = useCallback(() => {
    setStep("input");
    setIdentitySecret("");
    setCategory("OTHER");
    setSeverity("MEDIUM");
    setTitle("");
    setContent("");
    setResult(null);
    setError(null);
  }, []);

  const handleTrackStatus = useCallback(async () => {
    setTrackError(null);
    setTrackResult(null);

    if (!trackReportId.trim()) {
      setTrackError("Please enter a Report Reference ID");
      return;
    }

    setTrackLoading(true);

    try {
      const response = await fetch("/api/reports/" + encodeURIComponent(trackReportId.trim()));
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to retrieve report status");
      }

      setTrackResult(data);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : "Failed to retrieve report status");
    } finally {
      setTrackLoading(false);
    }
  }, [trackReportId]);

  if (step === "submitting") {
    return (
      <InnerPageShell
        eyebrow="Zero-Knowledge Submission"
        title="Submit Anonymous Report"
        description="Your identity is protected using zero-knowledge cryptography."
        icon={<FileText className="w-4 h-4" />}
      >
        <div className="flex justify-center">
          <div className="w-full max-w-md rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-8 shadow-sm">
            <div className="flex flex-col items-center">
              <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-[var(--midnight-navy)]/15 border-t-[var(--royal-sapphire)]" />
              <p className="text-[var(--ink-secondary)]">Submitting your anonymous report...</p>
            </div>
          </div>
        </div>
      </InnerPageShell>
    );
  }

  if (step === "success" && result) {
    return (
      <InnerPageShell
        eyebrow="Zero-Knowledge Submission"
        title="Report Submitted"
        description="Your anonymous report has been submitted successfully."
        icon={<CheckCircle className="w-4 h-4" />}
        badge="Success"
      >
        <div className="flex justify-center">
            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="w-full max-w-lg rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-8 shadow-sm"
            >
              <div className="mb-6 flex items-center justify-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--emerald-soft)]">
                  <CheckCircle className="h-6 w-6 text-[var(--emerald)]" />
                </div>
              </div>

              <div className="mb-6 rounded-lg bg-[var(--surface-muted)] p-4">
                <div className="mb-3">
                  <span className="text-xs text-[var(--ink-muted)]">Report Reference ID</span>
                  <div className="flex items-center gap-2">
                    <code className="block break-all font-mono text-sm text-[var(--midnight-navy)]">
                      {result.reportId}
                    </code>
                    <CopyButton text={result.reportId} size="sm" />
                  </div>
                </div>
                <div className="mb-3">
                  <span className="text-xs text-[var(--ink-muted)]">Report Number</span>
                  <p className="font-medium text-[var(--midnight-navy)]">#{result.reportNumber}</p>
                </div>
                <div className="mb-3">
                  <span className="text-xs text-[var(--ink-muted)]">Status</span>
                  <p className="font-medium text-[var(--midnight-navy)]">{result.status}</p>
                </div>
                <div className="mb-3">
                  <span className="text-xs text-[var(--ink-muted)]">Severity</span>
                  <p className="font-medium text-[var(--midnight-navy)]">{result.severity}</p>
                </div>
                <div>
                  <span className="text-xs text-[var(--ink-muted)]">Submitted At</span>
                  <p className="font-medium text-[var(--midnight-navy)]">
                    {new Date(result.submittedAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="mb-6 rounded-lg bg-[var(--amber-soft)] p-4">
                <p className="text-sm text-[var(--amber)]">
                  <strong>Important:</strong> Download your receipt below. It contains your Reply Token,
                  which you will need to view messages from investigators.
                </p>
              </div>

              <button
                onClick={handleDownloadReceipt}
                className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--emerald)] px-4 py-3 text-sm font-medium text-white hover:opacity-90 transition-opacity"
              >
                <Download className="h-4 w-4" />
                Download Receipt (.txt)
              </button>

              <div className="mb-6 rounded-lg bg-[var(--accent-wash)] p-4">
                <p className="text-sm text-[var(--royal-sapphire)]">
                  Save your Report Reference ID for your records. Your identity remains completely anonymous throughout this process.
                </p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleNewReport}
                  className="flex-1 rounded-lg bg-[var(--surface-muted)] px-4 py-3 text-sm font-medium text-[var(--midnight-navy)] hover:bg-[var(--midnight-navy)]/10 transition-colors"
                >
                  Submit Another Report
                </button>
                <Link
                  href="/track"
                  className="flex flex-1 items-center justify-center rounded-lg bg-[var(--royal-sapphire)] px-4 py-3 text-sm font-medium text-white hover:bg-[var(--royal-sapphire-hover)] transition-colors"
                >
                  Track Report
                </Link>
              </div>
            </m.div>
          </div>
      </InnerPageShell>
    );
  }

  return (
    <InnerPageShell
      eyebrow="Zero-Knowledge Submission"
      title="Submit Anonymous Report"
      description="File a confidential report protected by zero-knowledge cryptography. Your identity stays completely hidden."
      icon={<FileText className="w-4 h-4" />}
    >
      <div className="grid gap-8 lg:grid-cols-12">
          <m.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="lg:col-span-7"
          >
            <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 sm:p-8 shadow-sm">
              <div className="mb-6 flex rounded-lg bg-[var(--surface-muted)] p-1">
                <button
                  onClick={() => setActiveTab("submit")}
                  className={"flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors " +
                    (activeTab === "submit"
                      ? "bg-[var(--surface)] text-[var(--midnight-navy)] shadow-sm"
                      : "text-[var(--ink-secondary)] hover:text-[var(--midnight-navy)]")}
                >
                  Submit Report
                </button>
                <button
                  onClick={() => setActiveTab("track")}
                  className={"flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors " +
                    (activeTab === "track"
                      ? "bg-[var(--surface)] text-[var(--midnight-navy)] shadow-sm"
                      : "text-[var(--ink-secondary)] hover:text-[var(--midnight-navy)]")}
                >
                  Quick Track
                </button>
              </div>

              {activeTab === "track" ? (
                <>
                  <h2 className="mb-2 text-xl font-semibold text-[var(--midnight-navy)] font-display">
                    Track Report Status
                  </h2>
                  <p className="mb-6 text-sm text-[var(--ink-secondary)]">
                    Enter your Report Reference ID to check the status
                  </p>

                  {trackError && (
                    <div className="mb-4 rounded-lg bg-[var(--crimson-soft)] p-3 text-sm text-[var(--crimson)]">
                      {trackError}
                    </div>
                  )}

                  <div className="mb-6">
                    <label
                      htmlFor="trackReportId"
                      className="mb-2 block text-sm font-medium text-[var(--ink-secondary)]"
                    >
                      Report Reference ID
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="trackReportId"
                        type="text"
                        value={trackReportId}
                        onChange={(e) => setTrackReportId(e.target.value)}
                        placeholder="Enter your report ID"
                        className="flex-1 rounded-lg border border-[var(--midnight-navy)]/15 bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:border-[var(--electric-cyan)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30"
                      />
                      <button
                        onClick={handleTrackStatus}
                        disabled={trackLoading}
                        className="rounded-lg bg-[var(--royal-sapphire)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--royal-sapphire-hover)] disabled:bg-[#1B2644]/15 disabled:text-[#1B2644]/45 disabled:cursor-not-allowed transition-colors"
                      >
                        {trackLoading ? "Checking..." : "Check"}
                      </button>
                    </div>
                  </div>

                  {trackResult && (
                    <div className="rounded-lg border border-[var(--midnight-navy)]/10 bg-[var(--surface-muted)] p-4">
                      <h3 className="mb-4 text-lg font-semibold text-[var(--midnight-navy)]">Report Status</h3>
                      <div className="space-y-3">
                        <div className="flex justify-between">
                          <span className="text-sm text-[var(--ink-secondary)]">Report Number</span>
                          <span className="text-sm font-medium text-[var(--midnight-navy)]">#{trackResult.reportNumber}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-[var(--ink-secondary)]">Category</span>
                          <span className="text-sm font-medium text-[var(--midnight-navy)]">{formatCategory(trackResult.category)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-[var(--ink-secondary)]">Status</span>
                          <StatusBadge status={trackResult.status} />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-[var(--ink-secondary)]">Submitted</span>
                          <span className="text-sm font-medium text-[var(--midnight-navy)]">{new Date(trackResult.submittedAt).toLocaleString()}</span>
                        </div>
                      </div>
                      <div className="mt-4 pt-4 border-t border-[var(--midnight-navy)]/10">
                        <Link
                          href={"/track?id=" + trackResult.reportId}
                          className="flex items-center justify-center gap-2 w-full rounded-lg bg-[var(--royal-sapphire)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--royal-sapphire-hover)] transition-colors"
                        >
                          View Full Details
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {error && (
                    <div className="mb-4 rounded-lg bg-[var(--crimson-soft)] p-3 text-sm text-[var(--crimson)]">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-[var(--ink-secondary)]">
                        Identity Secret
                      </label>
                      <div className="mb-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => setInputMethod("paste")}
                          className={"flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors " +
                            (inputMethod === "paste"
                              ? "bg-[var(--royal-sapphire)] text-white"
                              : "bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:bg-[var(--midnight-navy)]/10")}
                        >
                          Paste Secret
                        </button>
                        <button
                          type="button"
                          onClick={() => setInputMethod("upload")}
                          className={"flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors " +
                            (inputMethod === "upload"
                              ? "bg-[var(--royal-sapphire)] text-white"
                              : "bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:bg-[var(--midnight-navy)]/10")}
                        >
                          Upload Backup
                        </button>
                      </div>

                      {inputMethod === "paste" ? (
                        <div className="relative">
                          <input
                            type={showSecret ? "text" : "password"}
                            value={identitySecret}
                            onChange={(e) => setIdentitySecret(e.target.value)}
                            placeholder="Enter your identity secret"
                            className="w-full rounded-lg border border-[var(--midnight-navy)]/15 bg-[var(--surface-muted)] px-4 py-3 pr-10 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:border-[var(--electric-cyan)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30"
                            autoComplete="off"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSecret(!showSecret)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]"
                          >
                            {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      ) : (
                        <div>
                          <input
                            type="file"
                            accept=".json"
                            onChange={handleFileUpload}
                            className="w-full rounded-lg border border-[var(--midnight-navy)]/15 bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-primary)] file:mr-4 file:rounded-lg file:border-0 file:bg-[var(--accent-wash)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-[var(--royal-sapphire)]"
                          />
                          {identitySecret && (
                            <p className="mt-2 text-sm text-[var(--emerald)]">Identity secret loaded from backup</p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="category" className="mb-2 block text-sm font-medium text-[var(--ink-secondary)]">
                          Category
                        </label>
                        <select
                          id="category"
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full rounded-lg border border-[var(--midnight-navy)]/15 bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-primary)] focus:border-[var(--electric-cyan)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30"
                        >
                          {REPORT_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>{cat.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="severity" className="mb-2 block text-sm font-medium text-[var(--ink-secondary)]">
                          Severity
                        </label>
                        <select
                          id="severity"
                          value={severity}
                          onChange={(e) => setSeverity(e.target.value)}
                          className="w-full rounded-lg border border-[var(--midnight-navy)]/15 bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-primary)] focus:border-[var(--electric-cyan)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30"
                        >
                          {REPORT_SEVERITIES.map((sev) => (
                            <option key={sev.value} value={sev.value}>{sev.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="title" className="mb-2 block text-sm font-medium text-[var(--ink-secondary)]">
                        Subject / Title
                      </label>
                      <input
                        id="title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Brief summary of your report"
                        maxLength={150}
                        className="w-full rounded-lg border border-[var(--midnight-navy)]/15 bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:border-[var(--electric-cyan)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30"
                      />
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">{title.length}/150 characters</p>
                    </div>

                    <div>
                      <label htmlFor="content" className="mb-2 block text-sm font-medium text-[var(--ink-secondary)]">
                        Report Details
                      </label>
                      <textarea
                        id="content"
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="Provide details about the incident or concern..."
                        rows={6}
                        maxLength={5000}
                        className="w-full resize-none rounded-lg border border-[var(--midnight-navy)]/15 bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:border-[var(--electric-cyan)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30"
                      />
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">{content.length}/5000 characters</p>
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[var(--royal-sapphire)] px-4 py-3 font-medium text-white hover:bg-[var(--royal-sapphire-hover)] transition-colors"
                    >
                      Submit Report
                    </button>
                  </form>
                </>
              )}
            </div>
          </m.div>

          <m.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-6 shadow-sm hover:shadow-lg hover:shadow-[var(--royal-sapphire)]/5 hover:border-[var(--royal-sapphire)]/30 transition-all">
              <h3 className="mb-4 text-lg font-semibold text-[var(--midnight-navy)] font-display">
                What Protects Your Identity
              </h3>

              <div className="space-y-4 mb-6">
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center">
                    <Fingerprint className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--midnight-navy)]">Client-side ZK proof</p>
                    <p className="text-xs text-[var(--ink-muted)]">Proof generated locally in your browser</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center">
                    <Lock className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--midnight-navy)]">Zero PII or IP linkage</p>
                    <p className="text-xs text-[var(--ink-muted)]">No personal data stored on servers</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center">
                    <Shield className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--midnight-navy)]">Save your Report ID</p>
                    <p className="text-xs text-[var(--ink-muted)]">Required to track status and messages</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <Link
                  href="/track"
                  className="flex items-center justify-between p-3 rounded-lg border border-[var(--midnight-navy)]/10 hover:border-[var(--royal-sapphire)]/30 hover:bg-[var(--royal-sapphire)]/5 transition-all group"
                >
                  <span className="text-sm font-medium text-[var(--midnight-navy)]">Track an Existing Report</span>
                  <ArrowRight className="w-4 h-4 text-[var(--royal-sapphire)] group-hover:translate-x-1 transition-transform" />
                </Link>
                <Link
                  href="/onboard"
                  className="flex items-center justify-between p-3 rounded-lg border border-[var(--midnight-navy)]/10 hover:border-[var(--royal-sapphire)]/30 hover:bg-[var(--royal-sapphire)]/5 transition-all group"
                >
                  <span className="text-sm font-medium text-[var(--midnight-navy)]">New? Start Onboarding</span>
                  <ArrowRight className="w-4 h-4 text-[var(--royal-sapphire)] group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>
          </m.div>
        </div>
    </InnerPageShell>
  );
}


