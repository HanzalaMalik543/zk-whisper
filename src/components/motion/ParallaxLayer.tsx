"use client";

import { m, useScroll, useTransform } from "framer-motion";
import { useRef, ReactNode } from "react";

interface ParallaxLayerProps { children: ReactNode; offset?: number; className?: string; }

export function ParallaxLayer({ children, offset = 50, className }: ParallaxLayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);
  return (<m.div ref={ref} style={{ y }} className={className}>{children}</m.div>);
}