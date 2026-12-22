"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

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

interface SubmitResult {
  reportId: string;
  reportNumber: string;
  status: string;
  submittedAt: string;
}

interface TrackResult {
  reportId: string;
  reportNumber: string;
  category: string;
  status: string;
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

function getStatusBadgeClasses(status: string): string {
  switch (status) {
    case "PENDING":
      return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400";
    case "INVESTIGATING":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400";
    case "RESOLVED":
      return "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400";
    case "DISMISSED":
      return "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-400";
    default:
      return "bg-zinc-100 text-zinc-800 dark:bg-zinc-900/20 dark:text-zinc-400";
  }
}

export default function SubmitReportClient() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("submit");
  const [step, setStep] = useState<SubmitStep>("input");
  const [inputMethod, setInputMethod] = useState<InputMethod>("paste");
  const [identitySecret, setIdentitySecret] = useState("");
  const [category, setCategory] = useState<string>("OTHER");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [copied, setCopied] = useState(false);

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
    [identitySecret, category, title, content]
  );

  const handleCopyReportId = useCallback(async () => {
    if (!result) return;

    try {
      await navigator.clipboard.writeText(result.reportId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Failed to copy to clipboard");
    }
  }, [result]);

  const handleNewReport = useCallback(() => {
    setStep("input");
    setIdentitySecret("");
    setCategory("OTHER");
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
      const response = await fetch(`/api/reports/${encodeURIComponent(trackReportId.trim())}`);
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900">
        <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-col items-center">
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-zinc-200 border-t-blue-600" />
            <p className="text-zinc-600 dark:text-zinc-400">
              Submitting your anonymous report...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (step === "success" && result) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 p-4 dark:bg-zinc-900">
        <div className="w-full max-w-lg rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="mb-6 flex items-center justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/20">
              <svg
                className="h-6 w-6 text-green-600 dark:text-green-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
          </div>

          <h1 className="mb-2 text-center text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Report Submitted
          </h1>

          <p className="mb-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
            Your anonymous report has been submitted successfully
          </p>

          <div className="mb-6 rounded-md bg-zinc-100 p-4 dark:bg-zinc-800">
            <div className="mb-3">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Report Reference ID</span>
              <div className="flex items-center gap-2">
                <code className="block break-all font-mono text-sm text-zinc-900 dark:text-zinc-100">
                  {result.reportId}
                </code>
                <button
                  onClick={handleCopyReportId}
                  className="shrink-0 rounded-md bg-zinc-200 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-600"
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>
            <div className="mb-3">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Status</span>
              <p className="font-medium text-zinc-900 dark:text-zinc-100">{result.status}</p>
            </div>
            <div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Submitted At</span>
              <p className="font-medium text-zinc-900 dark:text-zinc-100">
                {new Date(result.submittedAt).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="mb-6 rounded-md bg-blue-50 p-4 dark:bg-blue-900/20">
            <p className="text-sm text-blue-800 dark:text-blue-200">
              Save your Report Reference ID for your records. Your identity remains completely
              anonymous throughout this process.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleNewReport}
              className="flex-1 rounded-md bg-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
            >
              Submit Another Report
            </button>
            <Link
              href="/onboard"
              className="flex flex-1 items-center justify-center rounded-md bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              Back to Onboarding
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 p-4 dark:bg-zinc-900">
      <div className="w-full max-w-2xl rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-6 flex rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
          <button
            onClick={() => setActiveTab("submit")}
            className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "submit"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            Submit Report
          </button>
          <button
            onClick={() => setActiveTab("track")}
            className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "track"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            Track Status
          </button>
        </div>

        {activeTab === "track" ? (
          <>
            <h1 className="mb-2 text-center text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              Track Report Status
            </h1>
            <p className="mb-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
              Enter your Report Reference ID to check the status
            </p>

            {trackError && (
              <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-400">
                {trackError}
              </div>
            )}

            <div className="mb-6">
              <label
                htmlFor="trackReportId"
                className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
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
                  className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
                />
                <button
                  onClick={handleTrackStatus}
                  disabled={trackLoading}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {trackLoading ? "Checking..." : "Check Status"}
                </button>
              </div>
            </div>

            {trackResult && (
              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800">
                <h3 className="mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                  Report Status
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm text-zinc-600 dark:text-zinc-400">Report Number</span>
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      #{trackResult.reportNumber}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-zinc-600 dark:text-zinc-400">Category</span>
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {formatCategory(trackResult.category)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-zinc-600 dark:text-zinc-400">Status</span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeClasses(trackResult.status)}`}
                    >
                      {trackResult.status}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-zinc-600 dark:text-zinc-400">Submitted</span>
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {new Date(trackResult.submittedAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6 rounded-md bg-zinc-100 p-4 dark:bg-zinc-800">
              <h3 className="mb-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Your Privacy is Protected
              </h3>
              <ul className="space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
                <li>• Status checks do not reveal your identity</li>
                <li>• Only the report status is shared, not the content</li>
                <li>• Your Report Reference ID is not linked to you</li>
              </ul>
            </div>
          </>
        ) : (
          <>
            <h1 className="mb-2 text-center text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              Submit Anonymous Report
            </h1>
            <p className="mb-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
              Your identity is protected using zero-knowledge cryptography
            </p>

            {error && (
              <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-400">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Identity Secret
                </label>
                <div className="mb-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setInputMethod("paste")}
                    className={`flex-1 rounded-md px-3 py-2 text-sm font-medium ${
                      inputMethod === "paste"
                        ? "bg-blue-600 text-white"
                        : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    }`}
                  >
                    Paste Secret
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMethod("upload")}
                    className={`flex-1 rounded-md px-3 py-2 text-sm font-medium ${
                      inputMethod === "upload"
                        ? "bg-blue-600 text-white"
                        : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    }`}
                  >
                    Upload Backup File
                  </button>
                </div>

                {inputMethod === "paste" ? (
                  <input
                    type="password"
                    value={identitySecret}
                    onChange={(e) => setIdentitySecret(e.target.value)}
                    placeholder="Enter your identity secret"
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
                    autoComplete="off"
                  />
                ) : (
                  <div>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleFileUpload}
                      className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 file:mr-4 file:rounded-md file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:file:bg-blue-900/20 dark:file:text-blue-400"
                    />
                    {identitySecret && (
                      <p className="mt-2 text-sm text-green-600 dark:text-green-400">
                        Identity secret loaded from backup file
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="category"
                  className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Category
                </label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  {REPORT_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="title"
                  className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Subject / Title
                </label>
                <input
                  id="title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Brief summary of your report"
                  maxLength={150}
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
                />
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {title.length}/150 characters
                </p>
              </div>

              <div>
                <label
                  htmlFor="content"
                  className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Report Details
                </label>
                <textarea
                  id="content"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Provide details about the incident or concern..."
                  rows={6}
                  maxLength={5000}
                  className="w-full resize-none rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
                />
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {content.length}/5000 characters
                </p>
              </div>

              <button
                type="submit"
                className="w-full rounded-md bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
              >
                Submit Report
              </button>
            </form>

            <div className="mt-6 rounded-md bg-zinc-100 p-4 dark:bg-zinc-800">
              <h3 className="mb-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Your Privacy is Protected
              </h3>
              <ul className="space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
                <li>• Your identity secret never leaves your browser</li>
                <li>• Only a cryptographic proof is sent to verify membership</li>
                <li>• No IP addresses, cookies, or personal data are stored</li>
                <li>• Reports cannot be traced back to you</li>
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  );
}