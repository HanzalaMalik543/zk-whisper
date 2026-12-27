"use client";

import { ReactNode, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { m, LazyMotion, domAnimation, Transition } from "framer-motion";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { markAppNavigation } from "@/components/motion/IntroGate";

interface InnerPageShellProps {
  eyebrow: string;
  title: string;
  description: string;
  icon: ReactNode;
  badge?: string;
  maxWidth?: "5xl" | "6xl" | "7xl";
  children: ReactNode;
}

const standardTransition: Transition = {
  duration: 0.5,
  ease: [0.22, 1, 0.36, 1] as const,
};

export function InnerPageShell({
  eyebrow,
  title,
  description,
  icon,
  badge,
  maxWidth = "6xl",
  children,
}: InnerPageShellProps) {
  useEffect(() => {
    markAppNavigation();
  }, []);

  const maxWidthClass = {
    "5xl": "max-w-5xl",
    "6xl": "max-w-6xl",
    "7xl": "max-w-7xl",
  }[maxWidth];

  return (
    <LazyMotion features={domAnimation}>
      <div className="min-h-screen flex flex-col overflow-x-clip bg-[var(--warm-platinum)]">
        <Navbar />
        
        <div className="relative hero-mesh-gradient pt-28 pb-12 sm:pb-16 overflow-hidden">
          <div className="absolute inset-0 hero-grid opacity-20 pointer-events-none" />
          
          <m.div
            className="absolute w-[500px] h-[500px] rounded-full pointer-events-none"
            style={{
              left: "calc(70% - 250px)",
              top: "calc(30% - 250px)",
              background: "radial-gradient(circle, rgba(0, 229, 255, 0.12) 0%, transparent 70%)",
            }}
            animate={{
              x: [0, 20, -10, 0],
              y: [0, -15, 10, 0],
            }}
            transition={{
              duration: 12,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />

          <div className={"relative z-10 mx-auto px-4 sm:px-6 lg:px-8 " + maxWidthClass}>
            <m.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...standardTransition, delay: 0.1 }}
            >
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-sm text-[var(--warm-platinum)]/60 hover:text-[var(--electric-cyan)] transition-colors mb-6"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Home
              </Link>
            </m.div>

            <m.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...standardTransition, delay: 0.15 }}
              className="flex items-center gap-3 mb-4"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00E5FF]/25 bg-[#1B2644]/60">
                <span className="text-[#00E5FF]">{icon}</span>
                <span className="font-mono text-xs text-[#00E5FF] tracking-wide">
                  {eyebrow}
                </span>
              </div>
              {badge && (
                <span className="px-2.5 py-1 rounded-full bg-[var(--electric-cyan)]/15 text-[var(--electric-cyan)] text-xs font-medium">
                  {badge}
                </span>
              )}
            </m.div>

            <m.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...standardTransition, delay: 0.2 }}
              className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#F4F6FA] tracking-[-0.04em] mb-3"
            >
              {title}
            </m.h1>

            <m.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...standardTransition, delay: 0.25 }}
              className="text-lg text-[#F4F6FA]/70 max-w-2xl"
            >
              {description}
            </m.p>
          </div>
          
          <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-b from-transparent to-[var(--warm-platinum)]" />
        </div>

        <main className={"flex-1 py-10 sm:py-14 px-4 sm:px-6 lg:px-8"}>
          <div className={"mx-auto " + maxWidthClass}>
            {children}
          </div>
        </main>

        <Footer />
      </div>
    </LazyMotion>
  );
}
