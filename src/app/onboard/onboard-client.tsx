"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

type OnboardStep = "input" | "generating" | "submitting" | "success";

interface OnboardResult {
  organizationName: string;
  domain: string;
  orgId: string;
  leafIndex: number;
}

interface IdentityData {
  secret: string;
  commitment: string;
}

async function generateIdentity(): Promise<IdentityData> {
  const secretBytes = new Uint8Array(32);
  crypto.getRandomValues(secretBytes);

  const secret = Array.from(secretBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  const hashArray = new Uint8Array(hashBuffer);

  const commitment = Array.from(hashArray)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return { secret, commitment };
}

function createBackupFile(
  secret: string,
  commitment: string,
  orgName: string,
  domain: string,
  leafIndex: number
): string {
  const backupData = {
    version: "1.0",
    type: "zk-whisper-identity",
    createdAt: new Date().toISOString(),
    organization: {
      name: orgName,
      domain: domain,
    },
    identity: {
      secret: secret,
      commitment: commitment,
      leafIndex: leafIndex,
    },
    warning:
      "KEEP THIS FILE SECURE. This secret is required to submit anonymous reports. " +
      "If lost, you will need a new invite code to re-register.",
  };

  return JSON.stringify(backupData, null, 2);
}

export default function OnboardClient() {
  const [step, setStep] = useState<OnboardStep>("input");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<IdentityData | null>(null);
  const [result, setResult] = useState<OnboardResult | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);

      if (!inviteCode.trim()) {
        setError("Please enter your invite code");
        return;
      }

      setStep("generating");

      let generatedIdentity: IdentityData;
      try {
        generatedIdentity = await generateIdentity();
        setIdentity(generatedIdentity);
      } catch {
        setError("Failed to generate identity. Please try again.");
        setStep("input");
        return;
      }

      setStep("submitting");

      try {
        const response = await fetch("/api/onboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inviteCode: inviteCode.trim(),
            identityCommitment: generatedIdentity.commitment,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error ?? "Onboarding failed");
        }

        setResult(data);
        setStep("success");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Onboarding failed. Please try again.");
        setStep("input");
        setIdentity(null);
      }
    },
    [inviteCode]
  );

  const handleCopySecret = useCallback(async () => {
    if (!identity) return;

    try {
      await navigator.clipboard.writeText(identity.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Failed to copy to clipboard");
    }
  }, [identity]);

  const handleDownloadBackup = useCallback(() => {
    if (!identity || !result) return;

    const backupContent = createBackupFile(
      identity.secret,
      identity.commitment,
      result.organizationName,
      result.domain,
      result.leafIndex
    );

    const blob = new Blob([backupContent], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `zk-whisper-identity-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [identity, result]);

  if (step === "generating") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900">
        <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-col items-center">
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-zinc-200 border-t-blue-600" />
            <p className="text-zinc-600 dark:text-zinc-400">
              Generating cryptographic identity...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (step === "submitting") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900">
        <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-col items-center">
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-zinc-200 border-t-blue-600" />
            <p className="text-zinc-600 dark:text-zinc-400">
              Registering with organization...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (step === "success" && identity && result) {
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
            Onboarding Complete
          </h1>

          <p className="mb-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
            You are now registered with {result.organizationName}
          </p>

          <div className="mb-6 rounded-md bg-zinc-100 p-4 dark:bg-zinc-800">
            <div className="mb-2">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Organization</span>
              <p className="font-medium text-zinc-900 dark:text-zinc-100">
                {result.organizationName}
              </p>
            </div>
            <div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">Domain</span>
              <p className="font-medium text-zinc-900 dark:text-zinc-100">{result.domain}</p>
            </div>
          </div>

          <div className="mb-6 rounded-md border-2 border-amber-500 bg-amber-50 p-4 dark:border-amber-600 dark:bg-amber-900/20">
            <div className="mb-2 flex items-center gap-2">
              <svg
                className="h-5 w-5 text-amber-600 dark:text-amber-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <span className="font-semibold text-amber-800 dark:text-amber-200">
                Save Your Identity Secret
              </span>
            </div>
            <p className="mb-4 text-sm text-amber-800 dark:text-amber-200">
              This secret is required to submit anonymous reports. It will NOT be shown again. If
              you lose it, you will need a new invite code to re-register.
            </p>

            <div className="mb-4 rounded-md bg-white p-3 dark:bg-zinc-900">
              <label className="mb-1 block text-xs text-zinc-500 dark:text-zinc-400">
                Your Identity Secret
              </label>
              <code className="block break-all font-mono text-sm text-zinc-900 dark:text-zinc-100">
                {identity.secret}
              </code>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleCopySecret}
                className="flex-1 rounded-md bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
              >
                {copied ? "Copied!" : "Copy Secret"}
              </button>
              <button
                onClick={handleDownloadBackup}
                className="flex-1 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Download Backup
              </button>
            </div>
          </div>

          <Link
            href="/submit-report"
            className="flex w-full items-center justify-center rounded-md bg-green-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-700"
          >
            Go to Submit Report
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900">
      <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h1 className="mb-2 text-center text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          Employee Onboarding
        </h1>
        <p className="mb-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
          Enter your invite code to register with your organization
        </p>

        {error && (
          <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="invite-code"
              className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Invite Code
            </label>
            <input
              id="invite-code"
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Enter your invite code"
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-md bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
          >
            Continue
          </button>
        </form>

        <div className="mt-6 rounded-md bg-zinc-100 p-4 dark:bg-zinc-800">
          <h3 className="mb-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
            What happens next?
          </h3>
          <ul className="space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
            <li>• A unique cryptographic identity will be generated in your browser</li>
            <li>• Your identity commitment is registered with your organization</li>
            <li>• You will receive a secret key to submit anonymous reports</li>
            <li>• No wallet or personal information is required</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
