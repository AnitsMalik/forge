import React, { useEffect, useRef } from 'react';

interface InteractiveParticleBackgroundProps {
  theme: 'dark' | 'light' | string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  radius: number;
  baseAlpha: number;
  alpha: number;
  phase: number;
  phaseSpeed: number;
  color: string;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export const InteractiveParticleBackground: React.FC<InteractiveParticleBackgroundProps> = ({ theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = theme !== 'light';
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const palette = isDark
      ? ['#a78bfa', '#818cf8', '#38bdf8', '#c084fc', '#f472b6']
      : ['#7c3aed', '#4f46e5', '#0284c7', '#9333ea', '#db2777'];

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let animationFrameId = 0;

    const mouse = {
      x: -9999,
      y: -9999,
      targetX: -9999,
      targetY: -9999,
      active: false,
    };

    let particles: Particle[] = [];
    const ripples: Ripple[] = [];

    const createParticles = () => {
      const area = width * height;
      const count = Math.max(38, Math.min(105, Math.floor(area / 14500)));
      const next: Particle[] = [];

      for (let i = 0; i < count; i++) {
        const speed = 0.22 + Math.random() * 0.45;
        const angle = Math.random() * Math.PI * 2;
        const baseVx = Math.cos(angle) * speed;
        const baseVy = Math.sin(angle) * speed;
        const baseAlpha = isDark ? 0.35 + Math.random() * 0.5 : 0.28 + Math.random() * 0.42;

        next.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: baseVx,
          vy: baseVy,
          baseVx,
          baseVy,
          radius: 1.4 + Math.random() * 2.2,
          baseAlpha,
          alpha: baseAlpha,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.012 + Math.random() * 0.02,
          color: palette[Math.floor(Math.random() * palette.length)],
        });
      }
      particles = next;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      createParticles();
    };

    const handlePointerMove = (e: PointerEvent | MouseEvent) => {
      mouse.targetX = e.clientX;
      mouse.targetY = e.clientY;
      if (!mouse.active) {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
      }
    };

    const handlePointerLeave = () => {
      mouse.active = false;
    };

    const handleClick = (e: MouseEvent) => {
      if (prefersReducedMotion) return;
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        radius: 6,
        maxRadius: 190,
        alpha: isDark ? 0.42 : 0.3,
      });

      // Apply gentle radial impulse to nearby particles
      const burstRadius = 210;
      for (const p of particles) {
        const dx = p.x - e.clientX;
        const dy = p.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.1 && dist < burstRadius) {
          const force = (1 - dist / burstRadius) * 4.2;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }
      }
    };

    const hexToRgb = (hex: string): string => {
      const clean = hex.replace('#', '');
      const num = parseInt(clean, 16);
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      return `${r}, ${g}, ${b}`;
    };

    const rgbCache = new Map<string, string>();
    for (const c of palette) {
      rgbCache.set(c, hexToRgb(c));
    }

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Smooth cursor interpolation
      if (mouse.active) {
        mouse.x += (mouse.targetX - mouse.x) * 0.16;
        mouse.y += (mouse.targetY - mouse.y) * 0.16;

        // Soft ambient cursor glow
        const glowRadius = 220;
        const grad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, glowRadius);
        if (isDark) {
          grad.addColorStop(0, 'rgba(139, 92, 246, 0.18)');
          grad.addColorStop(0.45, 'rgba(56, 189, 248, 0.07)');
          grad.addColorStop(1, 'rgba(139, 92, 246, 0)');
        } else {
          grad.addColorStop(0, 'rgba(124, 58, 237, 0.11)');
          grad.addColorStop(0.5, 'rgba(2, 132, 199, 0.04)');
          grad.addColorStop(1, 'rgba(124, 58, 237, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      const linkDistance = 135;
      const cursorInteractRadius = 175;
      const cursorLinkRadius = 190;

      // Update particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!prefersReducedMotion) {
          p.phase += p.phaseSpeed;
          p.alpha = p.baseAlpha * (0.78 + 0.22 * Math.sin(p.phase));

          if (mouse.active) {
            const dx = mouse.x - p.x;
            const dy = mouse.y - p.y;
            const dist = Math.hypot(dx, dy);

            if (dist < cursorInteractRadius && dist > 1) {
              const ratio = 1 - dist / cursorInteractRadius;
              if (dist < 62) {
                // Gentle inner cushion so particles orbit cleanly instead of clumping on a single pixel
                const repel = ((62 - dist) / 62) * 0.35;
                p.vx -= (dx / dist) * repel;
                p.vy -= (dy / dist) * repel;
              } else {
                // Smooth magnetic pull + subtle tangential swirl
                const pull = ratio * 0.095;
                p.vx += (dx / dist) * pull - (dy / dist) * ratio * 0.03;
                p.vy += (dy / dist) * pull + (dx / dist) * ratio * 0.03;
              }
              p.alpha = Math.min(1, p.alpha + ratio * 0.45);
            }
          }

          // Ease velocity gently back toward natural drift
          p.vx += (p.baseVx - p.vx) * 0.025;
          p.vy += (p.baseVy - p.vy) * 0.025;

          // Clamp max velocity
          const speed = Math.hypot(p.vx, p.vy);
          const maxSpeed = 3.8;
          if (speed > maxSpeed) {
            p.vx = (p.vx / speed) * maxSpeed;
            p.vy = (p.vy / speed) * maxSpeed;
          }

          p.x += p.vx;
          p.y += p.vy;

          // Seamless edge wrapping
          const pad = 16;
          if (p.x < -pad) p.x = width + pad;
          else if (p.x > width + pad) p.x = -pad;
          if (p.y < -pad) p.y = height + pad;
          else if (p.y > height + pad) p.y = -pad;
        }
      }

      // Draw particle-to-particle constellation links
      ctx.lineWidth = 1;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < linkDistance * linkDistance) {
            const dist = Math.sqrt(distSq);
            const opacity = (1 - dist / linkDistance) * (isDark ? 0.24 : 0.16);
            ctx.strokeStyle = isDark
              ? `rgba(167, 139, 250, ${opacity.toFixed(3)})`
              : `rgba(124, 58, 237, ${opacity.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // Draw cursor-to-particle luminous filaments
        if (mouse.active) {
          const mdx = a.x - mouse.x;
          const mdy = a.y - mouse.y;
          const mDist = Math.hypot(mdx, mdy);
          if (mDist < cursorLinkRadius) {
            const mOpacity = (1 - mDist / cursorLinkRadius) * (isDark ? 0.52 : 0.36);
            const rgb = rgbCache.get(a.color) || '139, 92, 246';
            ctx.strokeStyle = `rgba(${rgb}, ${mOpacity.toFixed(3)})`;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.stroke();
            ctx.lineWidth = 1;
          }
        }
      }

      // Draw click ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += 4.2;
        r.alpha *= 0.94;
        if (r.radius >= r.maxRadius || r.alpha < 0.01) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = isDark
          ? `rgba(167, 139, 250, ${r.alpha.toFixed(3)})`
          : `rgba(124, 58, 237, ${r.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw particles with subtle outer glow
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const rgb = rgbCache.get(p.color) || '167, 139, 250';

        // Soft halo
        ctx.fillStyle = `rgba(${rgb}, ${(p.alpha * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.4, 0, Math.PI * 2);
        ctx.fill();

        // Crisp core
        ctx.fillStyle = `rgba(${rgb}, ${p.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        animationFrameId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    drawFrame();

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('click', handleClick);

    return () => {
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('click', handleClick);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  );
};
