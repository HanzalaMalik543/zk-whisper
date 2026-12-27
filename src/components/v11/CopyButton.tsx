"use client";

import { useState, useCallback } from "react";
import { Copy, Check } from "lucide-react";

interface CopyButtonProps {
  text: string;
  size?: "sm" | "md";
  className?: string;
  label?: string;
  showValue?: boolean;
}

export function CopyButton({
  text,
  size = "sm",
  className = "",
  label,
  showValue = false,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
    }
  }, [text]);

  const iconSize = size === "sm" ? "w-4 h-4" : "w-5 h-5";
  const paddingClass = size === "sm" ? "px-2.5 py-1.5" : "px-3 py-2";

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center gap-1.5 ${paddingClass} cursor-pointer select-none rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] active:scale-[0.97] transition-all ${className}`}
      aria-label={copied ? "Copied" : `Copy ${label || "text"}`}
    >
      {copied ? (
        <>
          <Check className={iconSize} strokeWidth={1.5} />
          <span className="text-[var(--emerald)] font-medium">Copied</span>
        </>
      ) : (
        <>
          <Copy className={iconSize} strokeWidth={1.5} />
          {label && <span className="text-sm">{label}</span>}
        </>
      )}
      {showValue && text && (
        <span className="font-mono text-xs truncate max-w-[120px] text-[var(--ink-muted)]">
          {text}
        </span>
      )}
    </button>
  );
}
