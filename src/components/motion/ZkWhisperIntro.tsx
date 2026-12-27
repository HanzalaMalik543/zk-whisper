"use client";

import { useEffect, useRef, useCallback, useState } from "react";

export interface ZkWhisperIntroProps {
  mode?: "loop" | "intro";
  onComplete?: () => void;
  className?: string;
}

const TOTAL_DURATION = 8250;
const TEXT_CONTENT = "ZK-WHISPER.";

const easeInOutCubic = (t: number): number => {
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
  return clamped < 0.5 ? 4 * clamped * clamped * clamped : 1 - ((-2 * clamped + 2) ** 3) / 2;
};

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const lerpColor = (c1: number[], c2: number[], t: number): string => {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return "rgb(" + r + ", " + g + ", " + b + ")";
};

const WARM_PLATINUM = [244, 246, 250];
const DEEP_SAPPHIRE = [8, 14, 33];
const MIDNIGHT_NAVY = [27, 38, 68];
const DARK_SLATE = [30, 46, 82];

export function ZkWhisperIntro({
  mode = "loop",
  onComplete,
  className = "",
}: ZkWhisperIntroProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const textOutlineRef = useRef<SVGTextElement>(null);
  const textFillRef = useRef<SVGTextElement>(null);
  const rafRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);
  const fontsReadyRef = useRef<boolean>(false);

  const [dimensions, setDimensions] = useState({ width: 1920, height: 1080 });
  const [textBounds, setTextBounds] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const textBoundsRef = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const [fontSize, setFontSize] = useState(100);
  const [periodBounds, setPeriodBounds] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [constructionLines, setConstructionLines] = useState<{ vertical: { id: string; x: number; length: number; direction: number }[]; horizontal: { id: string; y: number; length: number; direction: number }[] }>({ vertical: [], horizontal: [] });

  const charPathLengthRef = useRef(500);

  const bgColorRef = useRef("#F4F6FA");
  const linesDrawProgressRef = useRef(0);
  const linesOpacityRef = useRef(0);
  const textStrokeProgressRef = useRef(0);
  const textFillOpacityRef = useRef(0);
  const textFillColorRef = useRef("#1B2644");
  const auroraOpacityRef = useRef(0);
  const waveProgressRef = useRef(-1);
  const containerOpacityRef = useRef(1);
  const periodGlowRef = useRef(0);

  const prefersReducedMotion = useRef(false);

  useEffect(() => {
    const updateDimensions = () => {
      setDimensions({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    updateDimensions();
    
    const resizeObserver = new ResizeObserver(updateDimensions);
    resizeObserver.observe(document.documentElement);

    return () => resizeObserver.disconnect();
  }, []);

  const measureText = useCallback(() => {
    if (!textOutlineRef.current) return;

    const textEl = textOutlineRef.current;
    const vw = dimensions.width;
    const vh = dimensions.height;
    const isMobile = vw < 768;
    const targetRatio = isMobile ? 0.86 : 0.74;

    textEl.setAttribute("font-size", "100");
    
    const refBbox = textEl.getBBox();
    const refWidth = refBbox.width || 1;

    const scale = (vw * targetRatio) / refWidth;
    const finalSize = 100 * scale;
    const clampedSize = Math.max(24, Math.min(132, finalSize));
    const roundedSize = Math.floor(clampedSize);
    
    setFontSize(roundedSize);
    textEl.setAttribute("font-size", String(roundedSize));

    if (textFillRef.current) {
      textFillRef.current.setAttribute("font-size", String(roundedSize));
    }

    const finalBbox = textEl.getBBox();
    const newTextBounds = {
      x: finalBbox.x,
      y: finalBbox.y,
      width: finalBbox.width,
      height: finalBbox.height,
    };
    setTextBounds(newTextBounds);
    textBoundsRef.current = newTextBounds;

    charPathLengthRef.current = roundedSize * 5;

    let newPeriodBounds;
    try {
      const charCount = TEXT_CONTENT.length;
      const lastCharExtent = textEl.getExtentOfChar(charCount - 1);
      newPeriodBounds = {
        x: lastCharExtent.x,
        y: lastCharExtent.y,
        width: lastCharExtent.width,
        height: lastCharExtent.height,
      };
    } catch {
      newPeriodBounds = {
        x: finalBbox.x + finalBbox.width - finalBbox.width * 0.08,
        y: finalBbox.y,
        width: finalBbox.width * 0.08,
        height: finalBbox.height,
      };
    }
    setPeriodBounds(newPeriodBounds);

    const tb = newTextBounds;
    const capHeight = tb.y;
    const baseline = tb.y + tb.height;
    const midline = tb.y + tb.height / 2;
    const upperThird = tb.y + tb.height * 0.33;
    const lowerThird = tb.y + tb.height * 0.66;

    const charCount = TEXT_CONTENT.length;
    const charWidth = tb.width / charCount;
    const verticalPositions: number[] = [];
    
    for (let i = 0; i <= charCount; i++) {
      verticalPositions.push(tb.x + charWidth * i);
    }
    verticalPositions.unshift(tb.x - charWidth * 0.5);
    verticalPositions.push(tb.x + tb.width + charWidth * 0.5);

    const vertical = verticalPositions.map((xPos, i) => ({
      id: "v-" + i,
      x: xPos,
      length: vh,
      direction: i % 2 === 0 ? 1 : -1,
    }));

    const horizontalYs = [capHeight, upperThird, midline, lowerThird, baseline];
    const horizontal = horizontalYs.map((yPos, i) => ({
      id: "h-" + i,
      y: yPos,
      length: vw,
      direction: i % 2 === 0 ? 1 : -1,
    }));

    setConstructionLines({ vertical, horizontal });
  }, [dimensions]);

  useEffect(() => {
    const waitForFonts = () => {
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          fontsReadyRef.current = true;
          measureText();
        });
      }
      
      const fallbackTimeout = setTimeout(() => {
        fontsReadyRef.current = true;
        measureText();
      }, 400);

      return () => clearTimeout(fallbackTimeout);
    };

    return waitForFonts();
  }, [measureText]);

  useEffect(() => {
    if (fontsReadyRef.current) {
      measureText();
    }
  }, [dimensions, measureText]);

  const updateAnimation = useCallback((elapsed: number) => {
    if (!fontsReadyRef.current) return;

    const clamp = (val: number) => (val < 0 ? 0 : val > 1 ? 1 : val);

    if (elapsed >= 0 && elapsed <= 1900) {
      const progress = clamp(easeInOutCubic(elapsed / 1900));
      linesDrawProgressRef.current = progress;
      linesOpacityRef.current = progress;
    }

    if (elapsed >= 1100 && elapsed <= 2900) {
      const progress = clamp(easeInOutCubic((elapsed - 1100) / 1800));
      textStrokeProgressRef.current = progress;
    }

    if (elapsed >= 2600 && elapsed <= 3300) {
      const progress = clamp((elapsed - 2600) / 700);
      textFillOpacityRef.current = progress;
      periodGlowRef.current = progress < 0.5 ? progress * 2 : 2 - progress * 2;
    }

    if (elapsed >= 3300 && elapsed <= 5200) {
      const progress = clamp(easeInOutCubic((elapsed - 3300) / 1900));
      bgColorRef.current = lerpColor(WARM_PLATINUM, DEEP_SAPPHIRE, progress);
      linesOpacityRef.current = 1 - progress;
      textFillColorRef.current = lerpColor(MIDNIGHT_NAVY, DARK_SLATE, progress);
    }

    if (elapsed >= 5000 && elapsed <= 5600) {
      const progress = clamp((elapsed - 5000) / 600);
      auroraOpacityRef.current = progress;
    }

    if (elapsed >= 5000 && elapsed <= 6900) {
      const progress = clamp(easeInOutCubic((elapsed - 5000) / 1900));
      waveProgressRef.current = progress;
    }

    if (elapsed >= 6800 && elapsed <= 7600) {
      const progress = clamp((elapsed - 6800) / 800);
      auroraOpacityRef.current = 1 - progress * 0.7;
    }

    if (mode === "intro" && elapsed >= 7600 && elapsed <= 8250) {
      const progress = clamp((elapsed - 7600) / 650);
      containerOpacityRef.current = 1 - progress;
    }

    if (mode === "intro" && elapsed >= 8200 && !completedRef.current) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [mode, onComplete]);

  const renderFrame = useCallback((elapsed: number) => {
    if (!svgRef.current || !containerRef.current) return;

    containerRef.current.style.backgroundColor = bgColorRef.current;
    containerRef.current.style.opacity = String(containerOpacityRef.current);

    const linesGroup = svgRef.current.querySelector("#construction-lines") as SVGGElement | null;
    if (linesGroup) {
      linesGroup.style.opacity = String(linesOpacityRef.current * 0.18);
      const lines = linesGroup.querySelectorAll("line");
      lines.forEach((line) => {
        const totalLen = parseFloat(line.getAttribute("data-length") || "0");
        const drawn = totalLen * linesDrawProgressRef.current;
        line.setAttribute("stroke-dasharray", String(totalLen));
        line.setAttribute("stroke-dashoffset", String(totalLen - drawn));
      });
    }

    const periodReticle = svgRef.current.querySelector("#period-reticle-light") as SVGCircleElement | null;
    if (periodReticle) {
      periodReticle.style.opacity = String(linesOpacityRef.current * 2.2);
    }

    const textOutline = textOutlineRef.current;
    if (textOutline) {
      const totalLen = charPathLengthRef.current * TEXT_CONTENT.length;
      const drawn = totalLen * textStrokeProgressRef.current;
      textOutline.setAttribute("stroke-dasharray", String(totalLen));
      textOutline.setAttribute("stroke-dashoffset", String(totalLen - drawn));
      
      if (fontsReadyRef.current && elapsed >= 1100) {
        textOutline.style.opacity = "1";
      }
    }

    const textFill = textFillRef.current;
    if (textFill) {
      textFill.style.opacity = String(textFillOpacityRef.current);
      
      if (waveProgressRef.current >= 0 && waveProgressRef.current < 1) {
        textFill.setAttribute("fill", "url(#color-wave)");
      } else if (waveProgressRef.current >= 1) {
        textFill.setAttribute("fill", "#F4F6FA");
      } else {
        textFill.setAttribute("fill", textFillColorRef.current);
      }
    }

    const aurora = svgRef.current.querySelector("#aurora-glow") as SVGGElement | null;
    if (aurora) {
      aurora.style.opacity = String(auroraOpacityRef.current);
    }

    const waveGradient = svgRef.current.querySelector("#color-wave") as SVGLinearGradientElement | null;
    if (waveGradient && textBoundsRef.current.width > 0) {
      const tb = textBoundsRef.current;
      const waveHalfWidth = tb.width * 0.35;
      const startX = tb.x - waveHalfWidth;
      const endX = tb.x + tb.width + waveHalfWidth;
      const currentCenter = startX + waveProgressRef.current * (endX - startX);
      waveGradient.setAttribute("x1", String(currentCenter - waveHalfWidth));
      waveGradient.setAttribute("x2", String(currentCenter + waveHalfWidth));
    }

    const periodRing = svgRef.current.querySelector("#period-ring") as SVGCircleElement | null;
    if (periodRing) {
      const baseOpacity = waveProgressRef.current >= 1 ? 1 : periodGlowRef.current * 0.6;
      periodRing.style.opacity = String(baseOpacity);
    }
    }, []);

  const resetState = useCallback(() => {
    bgColorRef.current = "#F4F6FA";
    linesDrawProgressRef.current = 0;
    linesOpacityRef.current = 0;
    textStrokeProgressRef.current = 0;
    textFillOpacityRef.current = 0;
    textFillColorRef.current = "#1B2644";
    auroraOpacityRef.current = 0;
    waveProgressRef.current = -1;
    containerOpacityRef.current = 1;
    periodGlowRef.current = 0;

    if (containerRef.current) {
      containerRef.current.style.backgroundColor = "#F4F6FA";
      containerRef.current.style.opacity = "1";
    }

    if (svgRef.current) {
      const textOutline = svgRef.current.querySelector("#text-outline") as SVGTextElement | null;
      if (textOutline) textOutline.style.opacity = "0";
      
      const textFill = svgRef.current.querySelector("#text-fill") as SVGTextElement | null;
      if (textFill) textFill.style.opacity = "0";
      
      const constructionLines = svgRef.current.querySelector("#construction-lines") as SVGGElement | null;
      if (constructionLines) constructionLines.style.opacity = "0";
      
      const periodReticle = svgRef.current.querySelector("#period-reticle-light") as SVGCircleElement | null;
      if (periodReticle) periodReticle.style.opacity = "0";
      
      const aurora = svgRef.current.querySelector("#aurora-glow") as SVGGElement | null;
      if (aurora) aurora.style.opacity = "0";
      
      const periodRing = svgRef.current.querySelector("#period-ring") as SVGCircleElement | null;
      if (periodRing) periodRing.style.opacity = "0";
    }
  }, []);

  useEffect(() => {
    prefersReducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    completedRef.current = false;
    startTimeRef.current = 0;
    resetState();

    if (prefersReducedMotion.current) {
      bgColorRef.current = "#080E21";
      textFillOpacityRef.current = 1;
      waveProgressRef.current = 1;
      containerOpacityRef.current = 1;
      renderFrame(TOTAL_DURATION);
      onComplete?.();
      return;
    }

    const animate = (timestamp: number) => {
      if (!fontsReadyRef.current) {
        rafRef.current = requestAnimationFrame(animate);
        return;
      }

      if (startTimeRef.current === 0) {
        startTimeRef.current = timestamp;
      }

      const elapsed = timestamp - startTimeRef.current;
      updateAnimation(elapsed);
      renderFrame(elapsed);

      if (elapsed < TOTAL_DURATION) {
        rafRef.current = requestAnimationFrame(animate);
      } else if (mode === "loop") {
        startTimeRef.current = 0;
        resetState();
        rafRef.current = requestAnimationFrame(animate);
      }
    };

    rafRef.current = requestAnimationFrame(animate);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [mode, onComplete, updateAnimation, renderFrame, resetState]);

  const { vertical, horizontal } = constructionLines;
  const periodCenterX = periodBounds.x + periodBounds.width / 2;
  const periodCenterY = periodBounds.y + periodBounds.height * 0.85;

  return (
    <div
      ref={containerRef}
      className={"fixed inset-0 w-screen h-screen " + className}
      style={{ backgroundColor: "#F4F6FA" }}
    >
      <svg
        ref={svgRef}
        width={dimensions.width}
        height={dimensions.height}
        viewBox={"0 0 " + dimensions.width + " " + dimensions.height}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full"
      >
        <defs>
          <filter id="aurora-blur">
            <feGaussianBlur stdDeviation="80" />
          </filter>
          <linearGradient
            id="color-wave"
            gradientUnits="userSpaceOnUse"
            x1={textBounds.x - textBounds.width * 0.3}
            y1={dimensions.height / 2}
            x2={textBounds.x + textBounds.width * 0.3}
            y2={dimensions.height / 2}
            spreadMethod="pad"
          >
            <stop offset="0%" stopColor="#F4F6FA" />
            <stop offset="32%" stopColor="#60A5FA" />
            <stop offset="50%" stopColor="#00E5FF" />
            <stop offset="68%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1E2E52" />
          </linearGradient>
        </defs>

        <g id="construction-lines" style={{ opacity: 0 }}>
          {vertical.map((line) => (
            <line
              key={line.id}
              x1={line.x}
              y1={line.direction === 1 ? 0 : dimensions.height}
              x2={line.x}
              y2={line.direction === 1 ? dimensions.height : 0}
              stroke="#1B2644"
              strokeWidth="1"
              data-length={line.length}
            />
          ))}
          {horizontal.map((line) => (
            <line
              key={line.id}
              x1={line.direction === 1 ? 0 : dimensions.width}
              y1={line.y}
              x2={line.direction === 1 ? dimensions.width : 0}
              y2={line.y}
              stroke="#1B2644"
              strokeWidth="1"
              data-length={line.length}
            />
          ))}
        </g>

        <circle
          id="period-reticle-light"
          cx={periodCenterX}
          cy={periodCenterY}
          r={fontSize * 0.25}
          fill="none"
          stroke="#007C99"
          strokeWidth="1.5"
          style={{ opacity: 0 }}
        />

        <g id="aurora-glow" filter="url(#aurora-blur)" style={{ opacity: 0 }}>
          <ellipse
            cx={dimensions.width * 0.3}
            cy={dimensions.height * 0.5}
            rx={dimensions.width * 0.25}
            ry={dimensions.height * 0.15}
            fill="#1B2644"
          />
          <ellipse
            cx={dimensions.width * 0.5}
            cy={dimensions.height * 0.5}
            rx={dimensions.width * 0.2}
            ry={dimensions.height * 0.1}
            fill="rgba(0, 229, 255, 0.28)"
          />
          <ellipse
            cx={dimensions.width * 0.7}
            cy={dimensions.height * 0.5}
            rx={dimensions.width * 0.25}
            ry={dimensions.height * 0.15}
            fill="rgba(37, 99, 235, 0.28)"
          />
        </g>

        <text
          ref={textOutlineRef}
          id="text-outline"
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="middle"
          className="font-display"
          style={{
            fontFamily: "var(--font-display-custom, var(--font-space-grotesk)), system-ui, sans-serif",
            fontWeight: 800,
            letterSpacing: "-0.02em",
            opacity: 0,
          }}
          fontSize={fontSize}
          fill="none"
          stroke="#1B2644"
          strokeWidth="1.5"
          paintOrder="stroke"
        >
          {TEXT_CONTENT}
        </text>

        <text
          ref={textFillRef}
          id="text-fill"
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="middle"
          className="font-display"
          style={{
            fontFamily: "var(--font-display-custom, var(--font-space-grotesk)), system-ui, sans-serif",
            fontWeight: 800,
            letterSpacing: "-0.02em",
            opacity: 0,
          }}
          fontSize={fontSize}
          fill="#1B2644"
        >
          {TEXT_CONTENT}
        </text>

        <circle
          id="period-ring"
          cx={periodCenterX}
          cy={periodCenterY}
          r={fontSize * 0.18}
          fill="none"
          stroke="#00E5FF"
          strokeWidth="2"
          style={{ opacity: 0 }}
        />
      </svg>
    </div>
  );
}

