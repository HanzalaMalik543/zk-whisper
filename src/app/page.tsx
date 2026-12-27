"use client";

import { IntroGate } from "@/components/motion";
import Link from "next/link";
import { useState, useCallback, useRef, useEffect } from "react";
import { ArrowRight, Lock, FileText, Users, Building, Settings, ChevronRight, ChevronDown } from "lucide-react";
import { m, useScroll, useTransform, useSpring } from "framer-motion";
import { Navbar, Footer } from "@/components/layout";

export default function HomePage() {
  return (
    <IntroGate>
      <Navbar />
      <HomePageContent />
    </IntroGate>
  );
}

function HomePageContent() {
  const [mousePosition, setMousePosition] = useState({ x: 0.5, y: 0.5 });
  const heroRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (heroRef.current) {
      const rect = heroRef.current.getBoundingClientRect();
      setMousePosition({
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
      });
    }
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip">
      <HeroSection heroRef={heroRef} mousePosition={mousePosition} onMouseMove={handleMouseMove} />
      <HeroToBridgeSection />
      <BentoGridSection />
      <HowItWorksSection />
      <Footer />
    </div>
  );
}

interface HeroSectionProps {
  heroRef: React.RefObject<HTMLDivElement | null>;
  mousePosition: { x: number; y: number };
  onMouseMove: (e: React.MouseEvent<HTMLDivElement>) => void;
}

function HeroSection({ heroRef, mousePosition, onMouseMove }: HeroSectionProps) {
  const { scrollY } = useScroll();
  const glowY = useTransform(scrollY, [0, 500], [0, 100]);
  const glowOpacity = useTransform(scrollY, [0, 400], [0.3, 0]);

  return (
    <section
      ref={heroRef}
      onMouseMove={onMouseMove}
      className="relative min-h-screen hero-mesh-gradient overflow-hidden pt-16"
    >
      <div className="absolute inset-0 hero-grid opacity-20 pointer-events-none" />

      <m.div
        className="absolute w-[600px] h-[600px] rounded-full pointer-events-none"
        style={{
          left: "calc(" + (mousePosition.x * 100) + "% - 300px)",
          top: "calc(" + (mousePosition.y * 100) + "% - 300px)",
          background: "radial-gradient(circle, rgba(0, 229, 255, 0.15) 0%, transparent 70%)",
          y: glowY,
          opacity: glowOpacity,
        }}
      />

      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[var(--deep-sapphire)] pointer-events-none" />

      <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-4 sm:px-6 lg:px-8 py-16">
        <m.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="text-center max-w-4xl mx-auto"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[var(--electric-cyan)]/20 bg-[var(--midnight-navy)]/50 mb-8">
            <span className="font-mono text-xs text-[var(--warm-platinum)]/60 tracking-wider uppercase">
              Zero-Knowledge Whistleblowing
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold text-[var(--warm-platinum)] tracking-[-0.04em] mb-6">
            Speak Truth to Power,
            <br />
            <span className="bg-gradient-to-r from-[var(--electric-cyan)] via-[#38BDF8] to-[#60A5FA] bg-clip-text text-transparent">
              Anonymously
            </span>
          </h1>

          <p className="text-lg sm:text-xl text-[var(--warm-platinum)]/70 max-w-2xl mx-auto mb-10 leading-relaxed">
            Enterprise-grade whistleblowing protected by zero-knowledge proofs.
            Your identity stays hidden while your voice is heard.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/submit-report"
              className="group relative inline-flex items-center justify-center gap-2 px-8 py-4 rounded-lg font-semibold text-white bg-[var(--royal-sapphire)] hover:bg-[var(--royal-sapphire-hover)] shadow-lg shadow-[rgba(37,99,235,0.25)] transition-all"
            >
              <span className="flex items-center gap-2">
                Submit Anonymous Report
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </Link>

            <Link
              href="/track"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-lg font-semibold text-[var(--electric-cyan)] border border-[var(--electric-cyan)]/40 hover:border-[var(--electric-cyan)] hover:bg-[var(--electric-cyan)]/10 transition-all"
            >
              Track Your Report
            </Link>
          </div>
        </m.div>

        <m.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-20 w-full max-w-5xl mx-auto"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--midnight-navy)]/50 rounded-xl overflow-hidden border border-[var(--midnight-navy)]/30">
            {TRUST_PILLARS.map((pillar, index) => (
              <div
                key={pillar.id}
                className="flex flex-col p-6 bg-[var(--deep-sapphire)] hover:bg-[var(--midnight-navy)]/30 transition-colors"
              >
                <span className="font-mono text-xs text-[var(--electric-cyan)]/60 mb-2">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-sm font-medium text-[var(--warm-platinum)]/90">
                  {pillar.title}
                </span>
              </div>
            ))}
          </div>
        </m.div>

        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-[var(--warm-platinum)]/40"
        >
          <span className="text-xs font-mono">Scroll to explore</span>
          <ChevronDown className="w-4 h-4 animate-bounce" />
        </m.div>
      </div>
    </section>
  );
}

function HeroToBridgeSection() {
  return (
    <div className="h-32 hero-to-light-bridge" />
  );
}

const TRUST_PILLARS = [
  { id: "pii", title: "Zero PII Stored" },
  { id: "commitments", title: "Client-Side Commitments" },
  { id: "audit", title: "Immutable Audit Trail" },
  { id: "relay", title: "Blind 2-Way Relay" },
];

const BENTO_CARDS = [
  {
    id: "submit",
    title: "Submit Report",
    description: "File anonymous reports protected by zero-knowledge proofs",
    href: "/submit-report",
    icon: FileText,
    primary: true,
  },
  {
    id: "track",
    title: "Track Report",
    description: "Monitor your submission status with your secure report ID",
    href: "/track",
    icon: Lock,
    primary: true,
  },
  {
    id: "onboard",
    title: "Employee Onboarding",
    description: "Redeem invite code and generate your anonymous identity",
    href: "/onboard",
    icon: Users,
    primary: false,
  },
  {
    id: "company",
    title: "Company Admin",
    description: "Manage invite codes and review reports for your organization",
    href: "/company-admin",
    icon: Building,
    primary: false,
  },
  {
    id: "super",
    title: "Super Admin",
    description: "Register and manage organizations on the platform",
    href: "/super-admin",
    icon: Settings,
    primary: false,
  },
];

function BentoGridSection() {
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const cardRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const [mousePositions, setMousePositions] = useState<Map<string, { x: number; y: number }>>(new Map());
  const sectionRef = useRef<HTMLDivElement>(null);

  const handleCardMouseMove = useCallback((id: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    const card = cardRefs.current.get(id);
    if (card) {
      const rect = card.getBoundingClientRect();
      setMousePositions((prev) => {
        const next = new Map(prev);
        next.set(id, {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
        return next;
      });
    }
  }, []);

  const primaryCards = BENTO_CARDS.filter((c) => c.primary);
  const secondaryCards = BENTO_CARDS.filter((c) => !c.primary);

  return (
    <section ref={sectionRef} className="px-4 sm:px-6 lg:px-8 py-20 bg-[var(--warm-platinum)]">
      <div className="max-w-6xl mx-auto">
        <m.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="font-display text-3xl font-bold text-[var(--midnight-navy)] text-center mb-12 tracking-[-0.03em]"
        >
          Quick Access
        </m.h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {primaryCards.map((card, index) => {
            const Icon = card.icon;
            const pos = mousePositions.get(card.id);
            return (
              <m.div
                key={card.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.5, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <Link
                  href={card.href}
                  ref={(el) => {
                    if (el) cardRefs.current.set(card.id, el);
                  }}
                  onMouseEnter={() => setHoveredCard(card.id)}
                  onMouseLeave={() => setHoveredCard(null)}
                  onMouseMove={(e) => handleCardMouseMove(card.id, e)}
                  className="group relative h-full flex flex-col justify-between p-8 rounded-2xl bg-[var(--surface)] border border-[var(--midnight-navy)]/10 hover:border-[var(--electric-cyan)] overflow-hidden transition-all hover:shadow-lg hover:shadow-[var(--electric-cyan)]/10"
                >
                  <CornerTicks />

                  {hoveredCard === card.id && pos && (
                    <div
                      className="absolute w-64 h-64 rounded-full pointer-events-none opacity-20 transition-opacity"
                      style={{
                        left: pos.x - 128,
                        top: pos.y - 128,
                        background: "radial-gradient(circle, var(--electric-cyan) 0%, transparent 70%)",
                      }}
                    />
                  )}

                  <div className="relative z-10">
                    <div className="inline-flex p-3 rounded-xl bg-[var(--electric-cyan)]/10 mb-4">
                      <Icon className="w-6 h-6 text-[var(--electric-cyan-dark)]" />
                    </div>
                    <h3 className="text-xl font-semibold text-[var(--midnight-navy)] mb-2 group-hover:text-[var(--electric-cyan-dark)] transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-[var(--ink-secondary)]">{card.description}</p>
                  </div>

                  <div className="relative z-10 mt-6 flex items-center text-[var(--royal-sapphire)] font-medium">
                    <span>Get Started</span>
                    <ChevronRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              </m.div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {secondaryCards.map((card, index) => {
            const Icon = card.icon;
            const pos = mousePositions.get(card.id);
            return (
              <m.div
                key={card.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.5, delay: (index + 2) * 0.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <Link
                  href={card.href}
                  ref={(el) => {
                    if (el) cardRefs.current.set(card.id, el);
                  }}
                  onMouseEnter={() => setHoveredCard(card.id)}
                  onMouseLeave={() => setHoveredCard(null)}
                  onMouseMove={(e) => handleCardMouseMove(card.id, e)}
                  className="group relative h-full flex flex-col justify-between p-6 rounded-2xl bg-[var(--surface)] border border-[var(--midnight-navy)]/10 hover:border-[var(--royal-sapphire)] overflow-hidden transition-all hover:shadow-lg hover:shadow-[rgba(37,99,235,0.1)]"
                >
                  <CornerTicks />

                  {hoveredCard === card.id && pos && (
                    <div
                      className="absolute w-48 h-48 rounded-full pointer-events-none opacity-20 transition-opacity"
                      style={{
                        left: pos.x - 96,
                        top: pos.y - 96,
                        background: "radial-gradient(circle, var(--royal-sapphire) 0%, transparent 70%)",
                      }}
                    />
                  )}

                  <div className="relative z-10">
                    <div className="inline-flex p-2.5 rounded-lg bg-[var(--surface-muted)] mb-3">
                      <Icon className="w-5 h-5 text-[var(--ink-secondary)]" />
                    </div>
                    <h3 className="text-lg font-semibold text-[var(--midnight-navy)] mb-1.5 group-hover:text-[var(--royal-sapphire)] transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-sm text-[var(--ink-secondary)]">{card.description}</p>
                  </div>

                  <div className="relative z-10 mt-4 flex items-center text-sm text-[var(--royal-sapphire)] font-medium">
                    <span>Access</span>
                    <ChevronRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              </m.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function CornerTicks() {
  return (
    <>
      <div className="absolute top-2 left-2 w-3 h-px bg-[var(--midnight-navy)]/10" />
      <div className="absolute top-2 left-2 w-px h-3 bg-[var(--midnight-navy)]/10" />
      <div className="absolute top-2 right-2 w-3 h-px bg-[var(--midnight-navy)]/10" />
      <div className="absolute top-2 right-2 w-px h-3 bg-[var(--midnight-navy)]/10" />
      <div className="absolute bottom-2 left-2 w-3 h-px bg-[var(--midnight-navy)]/10" />
      <div className="absolute bottom-2 left-2 w-px h-3 bg-[var(--midnight-navy)]/10" />
      <div className="absolute bottom-2 right-2 w-3 h-px bg-[var(--midnight-navy)]/10" />
      <div className="absolute bottom-2 right-2 w-px h-3 bg-[var(--midnight-navy)]/10" />
    </>
  );
}

const PROTOCOL_STEPS = [
  { step: 1, title: "Org Invite", description: "Admin creates secure invite codes for employees to join the anonymous reporting system" },
  { step: 2, title: "Local Commitment", description: "Client-side cryptographic identity generation ensures zero server-side PII storage" },
  { step: 3, title: "Anonymous Report", description: "Zero-knowledge proof validates membership without revealing identity" },
  { step: 4, title: "Blind 2-Way Thread", description: "Encrypted communication channel enables follow-up without identity exposure" },
];

function HowItWorksSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [maxTranslate, setMaxTranslate] = useState(0);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    if (isMobile) return;

    const measureTrack = () => {
      if (trackRef.current && viewportRef.current) {
        const trackWidth = trackRef.current.scrollWidth;
        const viewportWidth = viewportRef.current.clientWidth;
        setMaxTranslate(trackWidth > viewportWidth ? trackWidth - viewportWidth : 0);
      }
    };

    measureTrack();

    const resizeObserver = new ResizeObserver(measureTrack);
    if (trackRef.current) resizeObserver.observe(trackRef.current);
    if (viewportRef.current) resizeObserver.observe(viewportRef.current);

    return () => resizeObserver.disconnect();
  }, [isMobile]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  });

  const trackX = useTransform(smoothProgress, [0, 1], [0, -maxTranslate]);

  useEffect(() => {
    const unsubscribe = smoothProgress.on("change", (value) => {
      const stepIndex = value < 0.25 ? 0 : value < 0.5 ? 1 : value < 0.75 ? 2 : 3;
      setActiveStep(stepIndex);
    });
    return unsubscribe;
  }, [smoothProgress]);

  const scrollToStep = (stepIndex: number) => {
    if (sectionRef.current) {
      const sectionRect = sectionRef.current.getBoundingClientRect();
      const sectionTop = window.scrollY + sectionRect.top;
      const scrollableHeight = sectionRect.height - window.innerHeight;
      const targetScroll = sectionTop + (stepIndex / 3) * scrollableHeight;
      window.scrollTo({ top: targetScroll, behavior: "smooth" });
    }
  };

  if (isMobile) {
    return (
      <section
        id="how-it-works"
        className="relative section-dark-stage py-20"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="font-display text-3xl font-bold text-[var(--warm-platinum)] text-center mb-8 tracking-[-0.03em]">
            How It Works
          </h2>

          <div className="relative h-1.5 bg-[var(--midnight-navy)]/50 rounded-full mb-8 overflow-hidden">
            <div
              className="absolute top-0 left-0 h-full rounded-full progress-gradient transition-transform duration-300"
              style={{ width: "100%", transform: "scaleX(" + ((activeStep + 1) / 4) + ")", transformOrigin: "left" }}
            />
          </div>

          <div className="flex justify-center gap-2 mb-8">
            {PROTOCOL_STEPS.map((step, index) => (
              <button
                key={step.step}
                onClick={() => setActiveStep(index)}
                className={"relative px-3 py-1.5 rounded-full text-sm font-medium transition-all " +
                  (activeStep === index
                    ? "bg-[var(--electric-cyan)] text-[var(--deep-sapphire)]"
                    : "bg-[var(--midnight-navy)]/50 text-[var(--warm-platinum)]/60")}
              >
                {step.step}
              </button>
            ))}
            <span className="ml-2 text-sm text-[var(--warm-platinum)]/50 self-center font-mono">
              Step {activeStep + 1} of 4
            </span>
          </div>

          <div className="flex flex-nowrap gap-4 overflow-x-auto snap-x snap-mandatory px-2 pb-4 -mx-2">
            {PROTOCOL_STEPS.map((step, index) => (
              <div
                key={step.step}
                className={"w-[85vw] shrink-0 snap-center p-6 rounded-2xl border backdrop-blur-sm " +
                  (activeStep === index
                    ? "bg-[var(--midnight-navy)]/80 border-[var(--electric-cyan)]/60"
                    : "bg-[var(--midnight-navy)]/40 border-[var(--midnight-navy)]/30")}
              >
                <div className="flex items-start gap-4">
                  <div className={"flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold " +
                    (activeStep === index
                      ? "bg-[var(--electric-cyan)] text-[var(--deep-sapphire)]"
                      : "bg-[var(--midnight-navy)] text-[var(--warm-platinum)]/50")}>
                    {String(step.step).padStart(2, "0")}
                  </div>
                  <div className="flex-1">
                    <h3 className={"text-xl font-semibold mb-2 " +
                      (activeStep === index ? "text-[var(--warm-platinum)]" : "text-[var(--warm-platinum)]/60")}>
                      {step.title}
                    </h3>
                    <p className={"text-sm leading-relaxed " +
                      (activeStep === index ? "text-[var(--warm-platinum)]/80" : "text-[var(--warm-platinum)]/40")}>
                      {step.description}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      className="relative section-dark-stage h-auto md:h-[280vh]"
    >
      <div className="md:sticky md:top-0 md:h-screen flex flex-col justify-center overflow-hidden pt-24 pb-10">
        <div className="max-w-6xl mx-auto px-6 w-full">
          <m.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="font-display text-3xl sm:text-4xl font-bold text-[var(--warm-platinum)] text-center mb-6 tracking-[-0.03em]"
          >
            How It Works
          </m.h2>

          <div className="relative h-1.5 bg-[var(--midnight-navy)]/50 rounded-full mb-6 overflow-hidden">
            <m.div
              className="absolute top-0 left-0 h-full rounded-full progress-gradient"
              style={{ scaleX: smoothProgress, transformOrigin: "left" }}
            />
          </div>

          <div className="flex justify-center gap-4 mb-8">
            {PROTOCOL_STEPS.map((step, index) => (
              <button
                key={step.step}
                onClick={() => scrollToStep(index)}
                className={"relative px-4 py-2 rounded-full text-sm font-medium transition-all " +
                  (activeStep === index
                    ? "bg-[var(--electric-cyan)] text-[var(--deep-sapphire)]"
                    : "bg-[var(--midnight-navy)]/50 text-[var(--warm-platinum)]/60 hover:bg-[var(--midnight-navy)] hover:text-[var(--warm-platinum)]")}
              >
                {step.step}
              </button>
            ))}
            <span className="ml-4 text-sm text-[var(--warm-platinum)]/50 self-center font-mono">
              Step {activeStep + 1} of 4
            </span>
          </div>

          <div ref={viewportRef} className="relative w-full overflow-hidden">
            <m.div
              ref={trackRef}
              style={{ x: trackX }}
              className="flex flex-row flex-nowrap items-stretch gap-8"
              initial={false}
            >
              <div className="w-[max(2rem,calc((100vw-640px)/2))] shrink-0" />
              {PROTOCOL_STEPS.map((step, index) => {
                const isActive = activeStep === index;
                return (
                  <div
                    key={step.step}
                    className={"w-[82vw] sm:w-[580px] lg:w-[640px] shrink-0 p-8 rounded-2xl border backdrop-blur-sm transition-all duration-300 " +
                      (isActive
                        ? "bg-[var(--midnight-navy)]/80 border-[var(--electric-cyan)]/60 shadow-lg shadow-[var(--electric-cyan)]/10 scale-100 opacity-100"
                        : "bg-[var(--midnight-navy)]/40 border-[var(--midnight-navy)]/30 scale-[0.96] opacity-55")}
                  >
                    <div className="flex items-start gap-6">
                      <div className={"flex-shrink-0 w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold transition-all " +
                        (isActive
                          ? "bg-[var(--electric-cyan)] text-[var(--deep-sapphire)]"
                          : "bg-[var(--midnight-navy)] text-[var(--warm-platinum)]/50")}>
                        {String(step.step).padStart(2, "0")}
                      </div>
                      <div className="flex-1">
                        <h3 className={"text-2xl font-semibold mb-3 transition-colors " +
                          (isActive ? "text-[var(--warm-platinum)]" : "text-[var(--warm-platinum)]/50")}>
                          {step.title}
                        </h3>
                        <p className={"text-lg leading-relaxed transition-colors " +
                          (isActive ? "text-[var(--warm-platinum)]/80" : "text-[var(--warm-platinum)]/40")}>
                          {step.description}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div className="w-[max(2rem,calc((100vw-640px)/2))] shrink-0" />
            </m.div>
          </div>
        </div>
      </div>
    </section>
  );
}

