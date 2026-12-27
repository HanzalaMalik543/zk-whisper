"use client";

import { useRef, useEffect, useCallback, useState } from "react";

interface Particle {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  size: number;
  opacity: number;
}

function cryptoRandom(): number {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return array[0] / (0xffffffff + 1);
}

export function ParticleWordmark() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const mouseRef = useRef({ x: -1000, y: -1000 });
  const animationIdRef = useRef<number>(0);
  const [key, setKey] = useState(0);

  const initializeParticles = useCallback((canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
    const text = "ZK-WHISPER";
    const fontSize = Math.min(canvas.width / 8, 80);
    
    ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    
    const textX = canvas.width / 2;
    const textY = canvas.height / 2;
    
    ctx.fillStyle = "rgba(11, 99, 246, 1)";
    ctx.fillText(text, textX, textY);
    
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = imageData.data;
    
    const particles: Particle[] = [];
    const gap = 4;
    
    for (let y = 0; y < canvas.height; y += gap) {
      for (let x = 0; x < canvas.width; x += gap) {
        const index = (y * canvas.width + x) * 4;
        const alpha = pixels[index + 3];
        
        if (alpha > 128) {
          const offsetX = (cryptoRandom() - 0.5) * 2;
          const offsetY = (cryptoRandom() - 0.5) * 2;
          
          particles.push({
            x: x + offsetX,
            y: y + offsetY,
            baseX: x,
            baseY: y,
            size: cryptoRandom() * 1.5 + 1,
            opacity: cryptoRandom() * 0.4 + 0.6,
          });
        }
      }
    }
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return particles;
  }, []);

  const handleReplay = useCallback(() => {
    setKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      particlesRef.current = initializeParticles(canvas, ctx);
    };

    resize();

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = {
        x: (e.clientX - rect.left) * window.devicePixelRatio,
        y: (e.clientY - rect.top) * window.devicePixelRatio,
      };
    };

    const handleMouseLeave = () => {
      mouseRef.current = { x: -1000, y: -1000 };
    };

    canvas.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseleave", handleMouseLeave);
    window.addEventListener("resize", resize);

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const mouse = mouseRef.current;
      const repulsionRadius = 100;
      const repulsionStrength = 0.15;
      const returnSpeed = 0.08;

      particlesRef.current.forEach((particle) => {
        const dx = mouse.x - particle.x;
        const dy = mouse.y - particle.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < repulsionRadius && distance > 0) {
          const force = (repulsionRadius - distance) / repulsionRadius;
          const angle = Math.atan2(dy, dx);
          particle.x -= Math.cos(angle) * force * repulsionStrength * repulsionRadius;
          particle.y -= Math.sin(angle) * force * repulsionStrength * repulsionRadius;
        }

        const homeX = particle.baseX - particle.x;
        const homeY = particle.baseY - particle.y;
        particle.x += homeX * returnSpeed;
        particle.y += homeY * returnSpeed;

        ctx.beginPath();
        ctx.arc(
          particle.x / window.devicePixelRatio,
          particle.y / window.devicePixelRatio,
          particle.size,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = `rgba(11, 99, 246, ${particle.opacity})`;
        ctx.fill();
      });

      animationIdRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      canvas.removeEventListener("mousemove", handleMouseMove);
      canvas.removeEventListener("mouseleave", handleMouseLeave);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationIdRef.current);
    };
  }, [key, initializeParticles]);

  return (
    <div className="relative w-full h-full">
      <canvas
        key={key}
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
      />
      <button
        onClick={handleReplay}
        className="absolute bottom-4 right-4 px-3 py-1.5 text-sm font-medium rounded-md bg-[var(--accent-wash)] text-[var(--accent-primary)] hover:bg-[var(--accent-hairline)] transition-colors"
        type="button"
        aria-label="Replay animation"
      >
        Replay
      </button>
    </div>
  );
}
