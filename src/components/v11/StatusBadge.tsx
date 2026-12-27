"use client";

type Status = "PENDING" | "UNDER_REVIEW" | "INVESTIGATING" | "RESOLVED" | "DISMISSED";

const statusStyles: Record<Status, string> = {
  PENDING: "bg-[var(--slate-status-soft)] text-[var(--slate-status)]",
  UNDER_REVIEW: "bg-[var(--amber-soft)] text-[var(--amber)]",
  INVESTIGATING: "bg-[var(--cobalt-soft)] text-[var(--accent-primary)]",
  RESOLVED: "bg-[var(--emerald-soft)] text-[var(--emerald)]",
  DISMISSED: "bg-[var(--slate-status-soft)] text-[var(--slate-status)]",
};

const statusLabels: Record<Status, string> = {
  PENDING: "Pending",
  UNDER_REVIEW: "Under Review",
  INVESTIGATING: "Investigating",
  RESOLVED: "Resolved",
  DISMISSED: "Dismissed",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusStyles[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}
