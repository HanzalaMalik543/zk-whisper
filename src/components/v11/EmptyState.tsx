"use client";

import { ReactNode } from "react";

type EmptyStateVariant = "default" | "subtle" | "card";

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  variant?: EmptyStateVariant;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  variant = "default",
}: EmptyStateProps) {
  const variantStyles: Record<EmptyStateVariant, string> = {
    default: "py-12 px-4",
    subtle: "py-8 px-4",
    card: "py-12 px-6 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-lg",
  };

  return (
    <div className={`flex flex-col items-center justify-center text-center ${variantStyles[variant]}`}>
      {icon && <div className="mb-4 text-[var(--ink-muted)]">{icon}</div>}
      <h3 className="text-lg font-semibold text-[var(--ink-primary)] mb-1">{title}</h3>
      {description && (
        <p className="text-sm text-[var(--ink-muted)] max-w-sm">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
