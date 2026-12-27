"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building, ChevronDown, Menu, Shield, X } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { AnimatePresence, m } from "framer-motion";

const navLinks = [
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/track", label: "Track Report" },
  { href: "/onboard", label: "Onboard Org" },
];

const innerPagePaths = ["/track", "/onboard", "/submit-report", "/company-admin", "/super-admin"];

function isNavActive(href: string, pathname: string): boolean {
  if (href.startsWith("/#")) {
    return pathname === "/";
  }
  return pathname.startsWith(href);
}

function ZKWhisperMark({ isHero }: { isHero: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className="w-8 h-8" fill="none">
      <path
        d="M16 2L28 9v14l-12 7L4 23V9l12-7z"
        stroke={isHero ? "var(--electric-cyan)" : "var(--royal-sapphire)"}
        strokeWidth="1.5"
        fill="none"
      />
      <path
        d="M16 8l8 4.5v9L16 26l-8-4.5v-9L16 8z"
        stroke={isHero ? "var(--warm-platinum)" : "var(--midnight-navy)"}
        strokeWidth="1.5"
        fill="none"
      />
      <circle cx="16" cy="16" r="3" fill={isHero ? "var(--electric-cyan)" : "var(--royal-sapphire)"} />
    </svg>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adminDropdownOpen, setAdminDropdownOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isHomepage = pathname === "/";
  const isInnerPage = innerPagePaths.some((p) => pathname.startsWith(p));
  const shouldUseDarkAtTop = isHomepage || isInnerPage;
  const isHero = shouldUseDarkAtTop && !isScrolled;

  useEffect(() => {
    if (!shouldUseDarkAtTop) {
      return;
    }

    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [shouldUseDarkAtTop]);

  useEffect(() => {
    if (!adminDropdownOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setAdminDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [adminDropdownOpen]);

  useEffect(() => {
    if (!adminDropdownOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAdminDropdownOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [adminDropdownOpen]);

  const handleHowItWorksClick = (e: React.MouseEvent) => {
    if (pathname === "/") {
      e.preventDefault();
      const element = document.getElementById("how-it-works");
      if (element) {
        element.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  const handleHomeClick = (e: React.MouseEvent) => {
    if (pathname === "/") {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <header
      className={"fixed top-0 left-0 right-0 z-50 border-b backdrop-blur-md transition-all duration-300 " +
        (isHero
          ? "bg-[var(--deep-sapphire)]/85 border-[var(--midnight-navy)]/30 text-[var(--warm-platinum)]"
          : "bg-[var(--warm-platinum)]/90 border-[var(--midnight-navy)]/10 text-[var(--midnight-navy)]")}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" onClick={handleHomeClick} className="flex items-center gap-2.5">
          <ZKWhisperMark isHero={isHero} />
          <span
            className={"font-display text-lg font-semibold transition-colors duration-300 " +
              (isHero ? "text-[var(--warm-platinum)]" : "text-[var(--midnight-navy)]")}
          >
            ZK-Whisper
          </span>
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={link.href === "/#how-it-works" ? handleHowItWorksClick : undefined}
              className={"relative px-3 py-2 text-sm font-medium transition-colors group " +
                (isHero
                  ? "text-[var(--warm-platinum)]/70 hover:text-[var(--warm-platinum)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--midnight-navy)]")}
            >
              {link.label}
              <span
                className={"absolute bottom-0 left-0 right-0 h-px scale-x-0 group-hover:scale-x-100 transition-transform duration-200 origin-left " +
                  (isHero ? "bg-[var(--electric-cyan)]/50" : "bg-[var(--royal-sapphire)]/50")}
              />
              {isNavActive(link.href, pathname) && (
                <m.div
                  layoutId="nav-indicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full"
                  style={{ backgroundColor: isHero ? "var(--electric-cyan)" : "var(--royal-sapphire)" }}
                  transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                />
              )}
            </Link>
          ))}
          <div ref={dropdownRef} className="relative">
            <button
              onClick={() => setAdminDropdownOpen(!adminDropdownOpen)}
              className={"ml-2 flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors rounded-md " +
                (isHero
                  ? "text-[var(--warm-platinum)]/50 hover:text-[var(--warm-platinum)]/70 hover:bg-[var(--warm-platinum)]/10"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]")}
            >
              Admin
              <ChevronDown className={"w-4 h-4 transition-transform duration-200 " + (adminDropdownOpen ? "rotate-180" : "")} />
            </button>
            <AnimatePresence>
              {adminDropdownOpen && (
                <m.div
                  initial={{ opacity: 0, scale: 0.95, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -10 }}
                  transition={{ type: "spring", stiffness: 400, damping: 25 }}
                  className={"absolute right-0 top-full mt-2 w-64 rounded-lg border shadow-lg overflow-hidden " +
                    (isHero
                      ? "bg-[var(--deep-sapphire)]/95 border-[var(--midnight-navy)]/30 backdrop-blur-md"
                      : "bg-[var(--surface)] border-[var(--midnight-navy)]/10")}
                >
                  <Link
                    href="/company-admin"
                    onClick={() => setAdminDropdownOpen(false)}
                    className={"flex items-start gap-3 p-3 transition-colors " +
                      (isHero
                        ? "hover:bg-[var(--warm-platinum)]/10"
                        : "hover:bg-[var(--surface-muted)]")}
                  >
                    <Building className={"h-5 w-5 mt-0.5 flex-shrink-0 " +
                      (isHero ? "text-[var(--electric-cyan)]" : "text-[var(--royal-sapphire)]")} />
                    <div>
                      <div className={"font-medium text-sm " +
                        (isHero ? "text-[var(--warm-platinum)]" : "text-[var(--midnight-navy)]")}>Company Admin</div>
                      <div className={"text-xs " +
                        (isHero ? "text-[var(--warm-platinum)]/50" : "text-[var(--ink-muted)]")}>Manage invites and triage reports</div>
                    </div>
                  </Link>
                  <Link
                    href="/super-admin"
                    onClick={() => setAdminDropdownOpen(false)}
                    className={"flex items-start gap-3 p-3 transition-colors border-t " +
                      (isHero
                        ? "hover:bg-[var(--warm-platinum)]/10 border-[var(--midnight-navy)]/30"
                        : "hover:bg-[var(--surface-muted)] border-[var(--midnight-navy)]/10")}
                  >
                    <Shield className={"h-5 w-5 mt-0.5 flex-shrink-0 " +
                      (isHero ? "text-[var(--electric-azure)]" : "text-[var(--electric-cyan-dark)]")} />
                    <div>
                      <div className={"font-medium text-sm " +
                        (isHero ? "text-[var(--warm-platinum)]" : "text-[var(--midnight-navy)]")}>Super Admin</div>
                      <div className={"text-xs " +
                        (isHero ? "text-[var(--warm-platinum)]/50" : "text-[var(--ink-muted)]")}>Manage orgs and platform health</div>
                    </div>
                  </Link>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-3">
          <Link
            href="/submit-report"
            className="inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold shadow-sm bg-[var(--royal-sapphire)] text-white hover:bg-[var(--royal-sapphire-hover)] shadow-[rgba(37,99,235,0.3)] transition-colors"
          >
            Submit Report
          </Link>
        </div>

        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className={"p-2 md:hidden transition-colors " +
            (isHero ? "text-[var(--warm-platinum)]/70" : "text-[var(--ink-secondary)]")}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </nav>

      <AnimatePresence>
        {mobileOpen && (
          <m.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className={"border-t md:hidden overflow-hidden " +
              (isHero
                ? "border-[var(--midnight-navy)]/30 bg-[var(--deep-sapphire)]/95"
                : "border-[var(--midnight-navy)]/10 bg-[var(--warm-platinum)]")}
          >
            <div className="px-4 py-4 space-y-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={(e) => {
                    if (link.href === "/#how-it-works") {
                      handleHowItWorksClick(e);
                    }
                    setMobileOpen(false);
                  }}
                  className={"block px-3 py-2 text-sm font-medium rounded-md transition-colors " +
                    (isHero
                      ? "text-[var(--warm-platinum)]/70 hover:bg-[var(--warm-platinum)]/10"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]")}
                >
                  {link.label}
                </Link>
              ))}
              <Link
                href="/company-admin"
                onClick={() => setMobileOpen(false)}
                className={"flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors " +
                  (isHero
                    ? "text-[var(--warm-platinum)]/50 hover:bg-[var(--warm-platinum)]/10"
                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]")}
              >
                <Building className="h-4 w-4" />
                Company Admin
              </Link>
              <Link
                href="/super-admin"
                onClick={() => setMobileOpen(false)}
                className={"flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-colors " +
                  (isHero
                    ? "text-[var(--warm-platinum)]/50 hover:bg-[var(--warm-platinum)]/10"
                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]")}
              >
                <Shield className="h-4 w-4" />
                Super Admin
              </Link>
              <div className="pt-2">
                <Link
                  href="/submit-report"
                  onClick={() => setMobileOpen(false)}
                  className="block w-full text-center rounded-lg px-4 py-2.5 text-sm font-semibold bg-[var(--royal-sapphire)] text-white hover:bg-[var(--royal-sapphire-hover)] transition-colors"
                >
                  Submit Report
                </Link>
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </header>
  );
}

