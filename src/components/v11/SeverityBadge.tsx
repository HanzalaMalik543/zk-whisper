"use client";

type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

const severityStyles: Record<Severity, string> = {
  LOW: "bg-[var(--slate-status-soft)] text-[var(--slate-status)]",
  MEDIUM: "bg-[var(--amber-soft)] text-[var(--amber)]",
  HIGH: "bg-[var(--orange-soft)] text-[var(--orange)]",
  CRITICAL: "bg-[var(--crimson)] text-white",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${severityStyles[severity]}`}
    >
      {severity}
    </span>
  );
}
