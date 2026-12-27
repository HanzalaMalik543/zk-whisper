"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { UserPlus, Key, Shield, Download, ArrowRight, CheckCircle } from "lucide-react";
import { m, Transition } from "framer-motion";
import { InnerPageShell } from "@/components/layout";
import { CopyButton } from "@/components/v11";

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

const standardTransition: Transition = {
  duration: 0.5,
  ease: [0.22, 1, 0.36, 1] as const,
};

export default function OnboardClient() {
  const [step, setStep] = useState<OnboardStep>("input");
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<IdentityData | null>(null);
  const [result, setResult] = useState<OnboardResult | null>(null);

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
    link.download = "zk-whisper-identity-" + Date.now() + ".json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [identity, result]);

  if (step === "generating" || step === "submitting") {
    return (
      <InnerPageShell
        eyebrow="Anonymous Identity Setup"
        title="Employee Onboarding"
        description="Redeem your organization invite and generate your anonymous cryptographic identity."
        icon={<UserPlus className="w-4 h-4" />}
      >
        <div className="flex justify-center">
          <div className="w-full max-w-md rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-8 shadow-sm">
            <div className="flex flex-col items-center">
              <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-[var(--midnight-navy)]/15 border-t-[var(--royal-sapphire)]" />
              <p className="text-[var(--ink-secondary)]">
                {step === "generating" ? "Generating cryptographic identity..." : "Registering with organization..."}
              </p>
            </div>
          </div>
        </div>
      </InnerPageShell>
    );
  }

  if (step === "success" && identity && result) {
    return (
      <InnerPageShell
        eyebrow="Anonymous Identity Setup"
        title="Onboarding Complete"
        description={"You are now registered with " + result.organizationName}
        icon={<CheckCircle className="w-4 h-4" />}
        badge="Success"
      >
        <div className="flex justify-center">
            <m.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={standardTransition}
              className="w-full max-w-lg rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-8 shadow-sm"
            >
              <div className="mb-6 flex items-center justify-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--emerald-soft)]">
                  <CheckCircle className="h-6 w-6 text-[var(--emerald)]" />
                </div>
              </div>

              <div className="mb-6 rounded-lg bg-[var(--surface-muted)] p-4">
                <div className="mb-2">
                  <span className="text-xs text-[var(--ink-muted)]">Organization</span>
                  <p className="font-medium text-[var(--midnight-navy)]">{result.organizationName}</p>
                </div>
                <div>
                  <span className="text-xs text-[var(--ink-muted)]">Domain</span>
                  <p className="font-medium text-[var(--midnight-navy)]">{result.domain}</p>
                </div>
              </div>

              <div className="mb-6 rounded-lg border-2 border-[var(--amber)] bg-[var(--amber-soft)] p-4">
                <div className="mb-2 flex items-center gap-2">
                  <Key className="h-5 w-5 text-[var(--amber)]" />
                  <span className="font-semibold text-[var(--amber)]">Save Your Identity Secret</span>
                </div>
                <p className="mb-4 text-sm text-[var(--amber)]">
                  This secret is required to submit anonymous reports. It will NOT be shown again.
                </p>

                <div className="mb-4 rounded-lg bg-[var(--surface)] p-3">
                  <label className="mb-1 block text-xs text-[var(--ink-muted)]">Your Identity Secret</label>
                  <code className="block break-all font-mono text-sm text-[var(--midnight-navy)]">
                    {identity.secret}
                  </code>
                </div>

                <div className="flex gap-2">
                  <div className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--surface-muted)] px-4 py-2 text-sm font-medium text-[var(--midnight-navy)]">
                    <span>Copy Secret</span>
                    <CopyButton text={identity.secret} size="sm" />
                  </div>
                  <button
                    onClick={handleDownloadBackup}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--royal-sapphire)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--royal-sapphire-hover)] transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Download Backup
                  </button>
                </div>
              </div>

              <Link
                href="/submit-report"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--emerald)] px-4 py-3 text-sm font-medium text-white hover:opacity-90 transition-opacity"
              >
                Go to Submit Report
                <ArrowRight className="w-4 h-4" />
              </Link>
            </m.div>
          </div>
      </InnerPageShell>
    );
  }

  return (
    <InnerPageShell
      eyebrow="Anonymous Identity Setup"
      title="Employee Onboarding"
      description="Redeem your organization invite and generate your anonymous cryptographic identity."
      icon={<UserPlus className="w-4 h-4" />}
    >
      <div className="grid gap-8 lg:grid-cols-12">
          <m.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={standardTransition}
            className="lg:col-span-7"
          >
            <div className="rounded-2xl border border-[var(--midnight-navy)]/10 bg-[var(--surface)] p-8 shadow-sm hover:shadow-lg hover:shadow-[var(--electric-cyan)]/5 hover:border-[var(--electric-cyan)]/30 transition-all">
              <h2 className="mb-2 text-xl font-semibold text-[var(--midnight-navy)] font-display">
                Enter Invite Code
              </h2>
              <p className="mb-6 text-[var(--ink-secondary)]">
                Your organization admin will provide you with a unique invite code
              </p>

              {error && (
                <div className="mb-4 rounded-lg bg-[var(--crimson-soft)] p-3 text-sm text-[var(--crimson)]">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="invite-code"
                    className="mb-2 block text-sm font-medium text-[var(--ink-secondary)]"
                  >
                    Invite Code
                  </label>
                  <input
                    id="invite-code"
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="e.g. INV-XXXX-XXXX"
                    className="w-full rounded-lg border border-[var(--midnight-navy)]/15 bg-[var(--surface-muted)] px-4 py-3 text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:border-[var(--electric-cyan)] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/30"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-lg bg-[var(--royal-sapphire)] px-4 py-3 font-medium text-white hover:bg-[var(--royal-sapphire-hover)] transition-colors"
                >
                  Continue
                </button>
              </form>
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
                Onboarding Checklist
              </h3>

              <div className="space-y-4 mb-6">
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center text-xs font-bold text-[var(--electric-cyan-dark)]">
                    1
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--midnight-navy)]">Enter org invite code</p>
                    <p className="text-xs text-[var(--ink-muted)]">Provided by your organization admin</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center text-xs font-bold text-[var(--electric-cyan-dark)]">
                    2
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--midnight-navy)]">Generate local secret</p>
                    <p className="text-xs text-[var(--ink-muted)]">Cryptographic identity created in your browser</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[var(--electric-cyan)]/10 flex items-center justify-center text-xs font-bold text-[var(--electric-cyan-dark)]">
                    3
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[var(--midnight-navy)]">Back up your secret</p>
                    <p className="text-xs text-[var(--ink-muted)]">Download or copy to a secure location</p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-[var(--surface-muted)] p-4 mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <Shield className="w-4 h-4 text-[var(--electric-cyan-dark)]" />
                  <span className="text-sm font-medium text-[var(--midnight-navy)]">Client-Side Security</span>
                </div>
                <p className="text-xs text-[var(--ink-muted)]">
                  Your secret stays inside your browser. Only a commitment hash is registered.
                </p>
              </div>

              <Link
                href="/submit-report"
                className="flex items-center justify-between p-3 rounded-lg border border-[var(--midnight-navy)]/10 hover:border-[var(--royal-sapphire)]/30 hover:bg-[var(--royal-sapphire)]/5 transition-all group"
              >
                <span className="text-sm font-medium text-[var(--midnight-navy)]">Already onboarded? Submit Report</span>
                <ArrowRight className="w-4 h-4 text-[var(--royal-sapphire)] group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </m.div>
        </div>
    </InnerPageShell>
  );
}

