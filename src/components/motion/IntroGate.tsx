"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useSyncExternalStore,
  ReactNode,
} from "react";
import { ZkWhisperIntro } from "./ZkWhisperIntro";

let introPlayedThisSession = false;
let hasNavigatedWithinApp = false;

export function markAppNavigation(): void {
  if (typeof window !== "undefined") {
    hasNavigatedWithinApp = true;
  }
}

function getReducedMotionSnapshot(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

function subscribeToReducedMotion(callback: () => void): () => void {
  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  mediaQuery.addEventListener("change", callback);
  return () => mediaQuery.removeEventListener("change", callback);
}

function shouldShowIntro(): boolean {
  if (introPlayedThisSession) return false;
  if (hasNavigatedWithinApp) return false;
  if (typeof window !== "undefined") {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      introPlayedThisSession = true;
      return false;
    }
  }
  return true;
}

export interface ReplayIntroContextValue {
  triggerReplay: () => void;
}

export const ReplayIntroContext = createContext<ReplayIntroContextValue | null>(null);

export function useReplayIntro(): ReplayIntroContextValue {
  const context = useContext(ReplayIntroContext);
  if (!context) {
    throw new Error("useReplayIntro must be used within ReplayIntroProvider or IntroGate");
  }
  return context;
}

interface IntroGateProps {
  children: ReactNode;
}

export function IntroGate({ children }: IntroGateProps) {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const [showOverlay, setShowOverlay] = useState(shouldShowIntro);
  const [isReplaying, setIsReplaying] = useState(false);

  const handleComplete = useCallback(() => {
    introPlayedThisSession = true;
    setShowOverlay(false);
    setIsReplaying(false);
  }, []);

  const triggerReplay = useCallback(() => {
    setIsReplaying(true);
    setShowOverlay(true);
  }, []);

  useEffect(() => {
    if (!showOverlay) return;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleComplete();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showOverlay, handleComplete]);

  if (prefersReducedMotion && !isReplaying) {
    return (
      <ReplayIntroContext.Provider value={{ triggerReplay }}>
        <div className="relative min-h-screen">
          {children}
        </div>
      </ReplayIntroContext.Provider>
    );
  }

  return (
    <ReplayIntroContext.Provider value={{ triggerReplay }}>
      <div className="relative min-h-screen">
        <div
          className={showOverlay ? "pointer-events-none select-none" : ""}
          aria-hidden={showOverlay}
        >
          {children}
        </div>
        {showOverlay && (
          <div 
            className="fixed inset-0 z-[100]"
            style={{ backgroundColor: "#F4F6FA" }}
          >
            <ZkWhisperIntro mode="intro" onComplete={handleComplete} />
            <button
              type="button"
              onClick={handleComplete}
              className="absolute bottom-8 right-8 text-sm font-medium bg-[#080E21]/85 text-[#F4F6FA] border border-[#00E5FF]/30 backdrop-blur-sm rounded-lg px-4 py-2 hover:bg-[#1B2644] transition-colors cursor-pointer select-none"
            >
              Skip Intro
            </button>
          </div>
        )}
      </div>
    </ReplayIntroContext.Provider>
  );
}

interface ReplayIntroProviderProps {
  children: ReactNode;
}

export function ReplayIntroProvider({ children }: ReplayIntroProviderProps) {
  const [isReplaying, setIsReplaying] = useState(false);

  const triggerReplay = useCallback(() => {
    setIsReplaying(true);
  }, []);

  const handleComplete = useCallback(() => {
    setIsReplaying(false);
  }, []);

  useEffect(() => {
    if (!isReplaying) return;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleComplete();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isReplaying, handleComplete]);

  return (
    <ReplayIntroContext.Provider value={{ triggerReplay }}>
      {children}
      {isReplaying && (
        <div 
          className="fixed inset-0 z-[100]"
          style={{ backgroundColor: "#F4F6FA" }}
        >
          <ZkWhisperIntro mode="intro" onComplete={handleComplete} />
          <button
            type="button"
            onClick={handleComplete}
            className="absolute bottom-8 right-8 text-sm font-medium bg-[#080E21]/85 text-[#F4F6FA] border border-[#00E5FF]/30 backdrop-blur-sm rounded-lg px-4 py-2 hover:bg-[#1B2644] transition-colors cursor-pointer select-none"
          >
            Skip Intro
          </button>
        </div>
      )}
    </ReplayIntroContext.Provider>
  );
}
