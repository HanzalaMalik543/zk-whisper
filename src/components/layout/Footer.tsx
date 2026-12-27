"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const footerLinks = [
  { label: "Home", href: "/" },
  { label: "Onboard", href: "/onboard" },
  { label: "Submit Report", href: "/submit-report" },
  { label: "Track", href: "/track" },
  { label: "Company Admin", href: "/company-admin" },
  { label: "Super Admin", href: "/super-admin" },
];

export function Footer() {
  const pathname = usePathname();

  const handleHomeClick = (e: React.MouseEvent, href: string) => {
    if (href === "/" && pathname === "/") {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <footer className="px-4 sm:px-6 lg:px-8 py-12 bg-[var(--deep-sapphire)] border-t border-[var(--midnight-navy)]/50">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8">
          <Link 
            href="/" 
            onClick={(e) => handleHomeClick(e, "/")}
            className="flex items-center gap-2 text-[var(--warm-platinum)] hover:text-[var(--electric-cyan)] transition-colors"
          >
            <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
              <path
                d="M16 2L28 9v14l-12 7L4 23V9l12-7z"
                stroke="currentColor"
                strokeWidth="1.5"
                fill="none"
              />
              <circle cx="16" cy="16" r="3" fill="var(--electric-cyan)" />
            </svg>
            <span className="font-display font-semibold">ZK-Whisper</span>
          </Link>

          <div className="flex flex-wrap items-center justify-center gap-6">
            {footerLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={(e) => handleHomeClick(e, link.href)}
                className="text-sm text-[var(--warm-platinum)]/60 hover:text-[var(--electric-cyan)] transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="text-sm text-[var(--warm-platinum)]/40 font-mono">
            Sepolia Testnet
          </div>
        </div>

        <div className="mt-8 pt-8 border-t border-[var(--midnight-navy)]/30 text-center">
          <p className="text-xs text-[var(--warm-platinum)]/40">
            Built with Next.js, TypeScript, Zero-Knowledge Proofs, and Ethereum
          </p>
        </div>
      </div>
    </footer>
  );
}

