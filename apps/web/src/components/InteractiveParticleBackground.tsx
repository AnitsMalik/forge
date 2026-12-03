import React, { useEffect, useRef } from 'react';

interface InteractiveParticleBackgroundProps {
  theme: 'dark' | 'light' | string;
}

type SocialPlatformKind =
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'linkedin'
  | 'x'
  | 'whatsapp'
  | 'tiktok'
  | 'ads';

interface SocialNode {
  kind: SocialPlatformKind;
  color: string;
  rgb: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  radius: number;
  scale: number;
  targetScale: number;
  phase: number;
  phaseSpeed: number;
}

interface MicroParticle {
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
  rgb: string;
}

interface SignalPulse {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
  speed: number;
  rgb: string;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  rgb: string;
}

const drawSocialGlyph = (
  ctx: CanvasRenderingContext2D,
  kind: SocialPlatformKind,
  size: number,
  strokeColor: string,
  fillColor: string
) => {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = fillColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'facebook': {
      // Crisp stylized "f"
      ctx.font = `700 ${Math.round(size * 1.38)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('f', 0.5, 1);
      break;
    }
    case 'linkedin': {
      // Crisp stylized "in"
      ctx.font = `700 ${Math.round(size * 1.02)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('in', 0, 0.8);
      break;
    }
    case 'instagram': {
      // Rounded square camera + lens + flash dot
      const s = size * 0.56;
      const r = size * 0.22;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(-s + r, -s);
      ctx.lineTo(s - r, -s);
      ctx.quadraticCurveTo(s, -s, s, -s + r);
      ctx.lineTo(s, s - r);
      ctx.quadraticCurveTo(s, s, s - r, s);
      ctx.lineTo(-s + r, s);
      ctx.quadraticCurveTo(-s, s, -s, s - r);
      ctx.lineTo(-s, -s + r);
      ctx.quadraticCurveTo(-s, -s, -s + r, -s);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, size * 0.24, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(size * 0.31, -size * 0.31, size * 0.075, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'youtube': {
      // Rounded rectangle + centered play triangle
      const w = size * 0.68;
      const h = size * 0.48;
      const r = size * 0.16;
      ctx.lineWidth = 1.55;
      ctx.beginPath();
      ctx.moveTo(-w + r, -h);
      ctx.lineTo(w - r, -h);
      ctx.quadraticCurveTo(w, -h, w, -h + r);
      ctx.lineTo(w, h - r);
      ctx.quadraticCurveTo(w, h, w - r, h);
      ctx.lineTo(-w + r, h);
      ctx.quadraticCurveTo(-w, h, -w, h - r);
      ctx.lineTo(-w, -h + r);
      ctx.quadraticCurveTo(-w, -h, -w + r, -h);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-size * 0.16, -size * 0.22);
      ctx.lineTo(size * 0.26, 0);
      ctx.lineTo(-size * 0.16, size * 0.22);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'x': {
      // Sharp geometric X mark
      const s = size * 0.46;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-s, -s);
      ctx.lineTo(s, s);
      ctx.moveTo(s, -s);
      ctx.lineTo(-s, s);
      ctx.stroke();
      break;
    }
    case 'whatsapp': {
      // Chat bubble with subtle tail + center message pulse
      const r = size * 0.52;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.arc(0, -size * 0.04, r, 0.22 * Math.PI, 0.72 * Math.PI, true);
      ctx.lineTo(-size * 0.54, size * 0.54);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-size * 0.16, -size * 0.04, size * 0.07, 0, Math.PI * 2);
      ctx.arc(0.02, -size * 0.04, size * 0.07, 0, Math.PI * 2);
      ctx.arc(size * 0.18, -size * 0.04, size * 0.07, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'tiktok': {
      // Sleek music note glyph (Reels / TikTok short-form video)
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-size * 0.18, size * 0.28, size * 0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(size * 0.04, size * 0.28);
      ctx.lineTo(size * 0.04, -size * 0.46);
      ctx.quadraticCurveTo(size * 0.18, -size * 0.2, size * 0.44, -size * 0.18);
      ctx.stroke();
      break;
    }
    case 'ads': {
      // Broadcast / Ad Campaign signal waves
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.34, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.34, Math.PI - 0.7, Math.PI + 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.54, -0.65, 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.54, Math.PI - 0.65, Math.PI + 0.65);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
};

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

    const platformSpecs: Array<{ kind: SocialPlatformKind; color: string; rgb: string }> = [
      { kind: 'facebook', color: '#3b82f6', rgb: '59, 130, 246' },
      { kind: 'instagram', color: '#ec4899', rgb: '236, 72, 153' },
      { kind: 'youtube', color: '#ef4444', rgb: '239, 68, 68' },
      { kind: 'linkedin', color: '#0ea5e9', rgb: '14, 165, 233' },
      { kind: 'x', color: isDark ? '#e2e8f0' : '#334155', rgb: isDark ? '226, 232, 240' : '51, 65, 85' },
      { kind: 'whatsapp', color: '#22c55e', rgb: '34, 197, 94' },
      { kind: 'tiktok', color: '#06b6d4', rgb: '6, 182, 212' },
      { kind: 'ads', color: '#8b5cf6', rgb: '139, 92, 246' },
    ];

    const microRgbs = isDark
      ? ['167, 139, 250', '96, 165, 250', '244, 114, 182', '56, 189, 248', '52, 211, 153']
      : ['124, 58, 237', '37, 99, 235', '219, 39, 119', '2, 132, 199', '16, 185, 129'];

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let animationFrameId = 0;
    let frameCount = 0;

    const mouse = {
      x: -9999,
      y: -9999,
      targetX: -9999,
      targetY: -9999,
      active: false,
    };

    let socialNodes: SocialNode[] = [];
    let microParticles: MicroParticle[] = [];
    const signalPulses: SignalPulse[] = [];
    const ripples: Ripple[] = [];

    const createNetwork = () => {
      const area = width * height;

      // 1. Social platform nodes (2 full sets on desktop, 1 set on small screens)
      const socialCount = width < 640 ? 10 : width < 1100 ? 14 : 18;
      const nextSocial: SocialNode[] = [];

      for (let i = 0; i < socialCount; i++) {
        const spec = platformSpecs[i % platformSpecs.length];
        const speed = 0.22 + Math.random() * 0.28;
        const angle = Math.random() * Math.PI * 2;
        const baseVx = Math.cos(angle) * speed;
        const baseVy = Math.sin(angle) * speed;

        // Distribute nicely across the screen using stratified sectors so icons never clump at start
        const cols = Math.ceil(Math.sqrt(socialCount * (width / Math.max(height, 1))));
        const rows = Math.ceil(socialCount / Math.max(cols, 1));
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cellW = width / Math.max(cols, 1);
        const cellH = height / Math.max(rows, 1);

        nextSocial.push({
          kind: spec.kind,
          color: spec.color,
          rgb: spec.rgb,
          x: col * cellW + cellW * (0.2 + Math.random() * 0.6),
          y: row * cellH + cellH * (0.2 + Math.random() * 0.6),
          vx: baseVx,
          vy: baseVy,
          baseVx,
          baseVy,
          radius: width < 640 ? 16 : 19,
          scale: 1,
          targetScale: 1,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.015 + Math.random() * 0.015,
        });
      }
      socialNodes = nextSocial;

      // 2. Supporting ambient micro-particles
      const microCount = Math.max(32, Math.min(72, Math.floor(area / 21000)));
      const nextMicro: MicroParticle[] = [];
      for (let i = 0; i < microCount; i++) {
        const speed = 0.2 + Math.random() * 0.42;
        const angle = Math.random() * Math.PI * 2;
        const baseVx = Math.cos(angle) * speed;
        const baseVy = Math.sin(angle) * speed;
        const baseAlpha = isDark ? 0.28 + Math.random() * 0.44 : 0.22 + Math.random() * 0.36;

        nextMicro.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: baseVx,
          vy: baseVy,
          baseVx,
          baseVy,
          radius: 1.3 + Math.random() * 1.9,
          baseAlpha,
          alpha: baseAlpha,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.012 + Math.random() * 0.02,
          rgb: microRgbs[Math.floor(Math.random() * microRgbs.length)],
        });
      }
      microParticles = nextMicro;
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
      createNetwork();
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

      // Multi-ring campaign broadcast pulse on click
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        radius: 10,
        maxRadius: 230,
        alpha: isDark ? 0.45 : 0.32,
        rgb: '139, 92, 246',
      });
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        radius: 2,
        maxRadius: 150,
        alpha: isDark ? 0.38 : 0.25,
        rgb: '56, 189, 248',
      });

      const burstRadius = 250;
      for (const s of socialNodes) {
        const dx = s.x - e.clientX;
        const dy = s.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.1 && dist < burstRadius) {
          const force = (1 - dist / burstRadius) * 2.8;
          s.vx += (dx / dist) * force;
          s.vy += (dy / dist) * force;
          // Send a glowing ad signal beam from click hub to nearby social nodes
          signalPulses.push({
            fromX: e.clientX,
            fromY: e.clientY,
            toX: s.x,
            toY: s.y,
            progress: 0,
            speed: 0.035 + Math.random() * 0.02,
            rgb: s.rgb,
          });
        }
      }

      for (const p of microParticles) {
        const dx = p.x - e.clientX;
        const dy = p.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.1 && dist < burstRadius) {
          const force = (1 - dist / burstRadius) * 4.0;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }
      }
    };

    const drawFrame = () => {
      frameCount++;
      ctx.clearRect(0, 0, width, height);

      // Smooth cursor tracking + radial command-hub halo
      if (mouse.active) {
        mouse.x += (mouse.targetX - mouse.x) * 0.16;
        mouse.y += (mouse.targetY - mouse.y) * 0.16;

        const glowRadius = 240;
        const grad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, glowRadius);
        if (isDark) {
          grad.addColorStop(0, 'rgba(139, 92, 246, 0.20)');
          grad.addColorStop(0.45, 'rgba(56, 189, 248, 0.08)');
          grad.addColorStop(1, 'rgba(139, 92, 246, 0)');
        } else {
          grad.addColorStop(0, 'rgba(124, 58, 237, 0.12)');
          grad.addColorStop(0.45, 'rgba(2, 132, 199, 0.05)');
          grad.addColorStop(1, 'rgba(124, 58, 237, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      const socialLinkDist = 250;
      const microLinkDist = 125;
      const cursorSocialDist = 245;
      const cursorMicroDist = 175;

      // Update micro-particles
      for (const p of microParticles) {
        if (!prefersReducedMotion) {
          p.phase += p.phaseSpeed;
          p.alpha = p.baseAlpha * (0.76 + 0.24 * Math.sin(p.phase));

          if (mouse.active) {
            const dx = mouse.x - p.x;
            const dy = mouse.y - p.y;
            const dist = Math.hypot(dx, dy);
            if (dist < cursorMicroDist && dist > 1) {
              const ratio = 1 - dist / cursorMicroDist;
              if (dist < 58) {
                const repel = ((58 - dist) / 58) * 0.34;
                p.vx -= (dx / dist) * repel;
                p.vy -= (dy / dist) * repel;
              } else {
                const pull = ratio * 0.085;
                p.vx += (dx / dist) * pull - (dy / dist) * ratio * 0.025;
                p.vy += (dy / dist) * pull + (dx / dist) * ratio * 0.025;
              }
              p.alpha = Math.min(1, p.alpha + ratio * 0.45);
            }
          }

          p.vx += (p.baseVx - p.vx) * 0.025;
          p.vy += (p.baseVy - p.vy) * 0.025;

          const speed = Math.hypot(p.vx, p.vy);
          if (speed > 3.5) {
            p.vx = (p.vx / speed) * 3.5;
            p.vy = (p.vy / speed) * 3.5;
          }

          p.x += p.vx;
          p.y += p.vy;

          const pad = 16;
          if (p.x < -pad) p.x = width + pad;
          else if (p.x > width + pad) p.x = -pad;
          if (p.y < -pad) p.y = height + pad;
          else if (p.y > height + pad) p.y = -pad;
        }
      }

      // Update social nodes with soft node-to-node separation & cursor attraction
      for (let i = 0; i < socialNodes.length; i++) {
        const s = socialNodes[i];
        if (!prefersReducedMotion) {
          s.phase += s.phaseSpeed;
          s.targetScale = 1;

          // Keep social badges gently separated so icons never overlap
          for (let j = i + 1; j < socialNodes.length; j++) {
            const o = socialNodes[j];
            const dx = s.x - o.x;
            const dy = s.y - o.y;
            const dist = Math.hypot(dx, dy);
            const minSep = (s.radius + o.radius) * 2.15;
            if (dist > 0.1 && dist < minSep) {
              const push = ((minSep - dist) / minSep) * 0.06;
              const nx = dx / dist;
              const ny = dy / dist;
              s.vx += nx * push;
              s.vy += ny * push;
              o.vx -= nx * push;
              o.vy -= ny * push;
            }
          }

          if (mouse.active) {
            const dx = mouse.x - s.x;
            const dy = mouse.y - s.y;
            const dist = Math.hypot(dx, dy);
            if (dist < cursorSocialDist && dist > 1) {
              const ratio = 1 - dist / cursorSocialDist;
              s.targetScale = 1 + ratio * 0.26;
              if (dist < 82) {
                const repel = ((82 - dist) / 82) * 0.22;
                s.vx -= (dx / dist) * repel;
                s.vy -= (dy / dist) * repel;
              } else {
                const pull = ratio * 0.048;
                s.vx += (dx / dist) * pull - (dy / dist) * ratio * 0.015;
                s.vy += (dy / dist) * pull + (dx / dist) * ratio * 0.015;
              }
            }
          }

          s.scale += (s.targetScale - s.scale) * 0.12;
          s.vx += (s.baseVx - s.vx) * 0.02;
          s.vy += (s.baseVy - s.vy) * 0.02;

          const speed = Math.hypot(s.vx, s.vy);
          if (speed > 2.2) {
            s.vx = (s.vx / speed) * 2.2;
            s.vy = (s.vy / speed) * 2.2;
          }

          s.x += s.vx;
          s.y += s.vy;

          const pad = s.radius + 14;
          if (s.x < -pad) s.x = width + pad;
          else if (s.x > width + pad) s.x = -pad;
          if (s.y < -pad) s.y = height + pad;
          else if (s.y > height + pad) s.y = -pad;
        }
      }

      // Periodically spawn ambient ad-signal pulses traveling between connected social platforms
      if (!prefersReducedMotion && frameCount % 26 === 0 && signalPulses.length < 18 && socialNodes.length > 1) {
        const idxA = Math.floor(Math.random() * socialNodes.length);
        const nodeA = socialNodes[idxA];
        let nearest: SocialNode | null = null;
        let nearestDist = socialLinkDist * 1.15;
        for (let j = 0; j < socialNodes.length; j++) {
          if (j === idxA) continue;
          const d = Math.hypot(nodeA.x - socialNodes[j].x, nodeA.y - socialNodes[j].y);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = socialNodes[j];
          }
        }
        if (nearest) {
          signalPulses.push({
            fromX: nodeA.x,
            fromY: nodeA.y,
            toX: nearest.x,
            toY: nearest.y,
            progress: 0,
            speed: 0.016 + Math.random() * 0.014,
            rgb: nodeA.rgb,
          });
        }
      }

      // Draw micro-particle subtle web
      ctx.lineWidth = 0.85;
      for (let i = 0; i < microParticles.length; i++) {
        const a = microParticles[i];
        for (let j = i + 1; j < microParticles.length; j++) {
          const b = microParticles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < microLinkDist * microLinkDist) {
            const dist = Math.sqrt(distSq);
            const opacity = (1 - dist / microLinkDist) * (isDark ? 0.16 : 0.11);
            ctx.strokeStyle = isDark
              ? `rgba(167, 139, 250, ${opacity.toFixed(3)})`
              : `rgba(124, 58, 237, ${opacity.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Draw Social-to-Social glowing gradient connection bridges
      for (let i = 0; i < socialNodes.length; i++) {
        const a = socialNodes[i];
        for (let j = i + 1; j < socialNodes.length; j++) {
          const b = socialNodes[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < socialLinkDist) {
            const opacity = (1 - dist / socialLinkDist) * (isDark ? 0.36 : 0.24);
            const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
            grad.addColorStop(0, `rgba(${a.rgb}, ${opacity.toFixed(3)})`);
            grad.addColorStop(1, `rgba(${b.rgb}, ${opacity.toFixed(3)})`);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // Draw active Cursor -> Social Platform brand-colored connection beams
        if (mouse.active) {
          const mDist = Math.hypot(a.x - mouse.x, a.y - mouse.y);
          if (mDist < cursorSocialDist) {
            const mOpacity = (1 - mDist / cursorSocialDist) * (isDark ? 0.65 : 0.45);
            const grad = ctx.createLinearGradient(mouse.x, mouse.y, a.x, a.y);
            grad.addColorStop(0, `rgba(139, 92, 246, ${(mOpacity * 0.9).toFixed(3)})`);
            grad.addColorStop(1, `rgba(${a.rgb}, ${mOpacity.toFixed(3)})`);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(mouse.x, mouse.y);
            ctx.lineTo(a.x, a.y);
            ctx.stroke();
          }
        }
      }

      // Draw traveling luminous ad-signal packets
      for (let i = signalPulses.length - 1; i >= 0; i--) {
        const sp = signalPulses[i];
        sp.progress += sp.speed;
        if (sp.progress >= 1) {
          signalPulses.splice(i, 1);
          continue;
        }
        const px = sp.fromX + (sp.toX - sp.fromX) * sp.progress;
        const py = sp.fromY + (sp.toY - sp.fromY) * sp.progress;
        const fade = Math.sin(sp.progress * Math.PI);

        // Soft packet halo
        ctx.fillStyle = `rgba(${sp.rgb}, ${(fade * 0.32).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, 6.5, 0, Math.PI * 2);
        ctx.fill();

        // Bright core
        ctx.fillStyle = `rgba(255, 255, 255, ${(fade * 0.92).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw click campaign broadcast ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += 4.4;
        r.alpha *= 0.945;
        if (r.radius >= r.maxRadius || r.alpha < 0.01) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(${r.rgb}, ${r.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw micro-particles
      for (const p of microParticles) {
        ctx.fillStyle = `rgba(${p.rgb}, ${(p.alpha * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${p.rgb}, ${p.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw glowing glassmorphic Social Platform Nodes
      for (const s of socialNodes) {
        const breathe = 0.85 + 0.15 * Math.sin(s.phase);
        const r = s.radius * s.scale;
        const nearCursor =
          mouse.active && Math.hypot(s.x - mouse.x, s.y - mouse.y) < cursorSocialDist;

        ctx.save();
        ctx.translate(s.x, s.y);

        // Outer brand glow aura
        const auraRadius = r * (nearCursor ? 2.15 : 1.7);
        const aura = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, auraRadius);
        aura.addColorStop(0, `rgba(${s.rgb}, ${((isDark ? 0.28 : 0.18) * breathe).toFixed(3)})`);
        aura.addColorStop(1, `rgba(${s.rgb}, 0)`);
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
        ctx.fill();

        // Frosted circular badge backdrop
        ctx.fillStyle = isDark
          ? `rgba(15, 23, 42, ${nearCursor ? '0.82' : '0.64'})`
          : `rgba(255, 255, 255, ${nearCursor ? '0.92' : '0.78'})`;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Brand-colored luminous ring border
        ctx.strokeStyle = `rgba(${s.rgb}, ${((nearCursor ? 0.92 : 0.56) * breathe).toFixed(3)})`;
        ctx.lineWidth = nearCursor ? 1.85 : 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp social media vector icon
        const iconColor = nearCursor
          ? s.color
          : `rgba(${s.rgb}, ${(isDark ? 0.88 : 0.82).toFixed(2)})`;
        drawSocialGlyph(ctx, s.kind, r * 0.72, iconColor, iconColor);

        ctx.restore();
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
