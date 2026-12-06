'use client';

import React, { useEffect, useRef } from 'react';

interface CosmicSpaceBackdropProps {
  phase: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  voiceEnergy: number;
  chainStage: 'IDLE' | 'BINDING' | 'TENSION' | 'SHATTERED';
}

interface Star {
  x: number;
  y: number;
  depth: number; // 0.2 (deep) .. 1.0 (near)
  radius: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  hasFlare: boolean;
  tint: 'white' | 'primary' | 'secondary';
}

interface FireflyMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  coreRadius: number; // Crisp pinpoint 0.9..2.1px (NO oversized foggy bokeh!)
  phase: number;
  driftFreq: number;
  alpha: number;
  tone: 'primary' | 'secondary' | 'white';
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(curr: RGB, target: RGB, t: number): void {
  curr.r = lerp(curr.r, target.r, t);
  curr.g = lerp(curr.g, target.g, t);
  curr.b = lerp(curr.b, target.b, t);
}

function getTargetPalette(phase: number): { primary: RGB; secondary: RGB; glow: RGB } {
  if (phase >= 6) {
    // Supernova Crimson + Imperial Gold (still restrained against pitch-black void)
    return {
      primary: { r: 255, g: 42, b: 75 },
      secondary: { r: 246, g: 196, b: 83 },
      glow: { r: 254, g: 240, b: 138 },
    };
  }
  if (phase === 4 || phase === 5) {
    // Verified Emerald + Ice Cyan
    return {
      primary: { r: 16, g: 185, b: 129 },
      secondary: { r: 56, g: 189, b: 248 },
      glow: { r: 167, g: 243, b: 208 },
    };
  }
  // Phase 1–3: Pitch-Black Astral Void with Deep Sapphire & Indigo-Violet dust
  return {
    primary: { r: 56, g: 189, b: 248 },
    secondary: { r: 129, g: 140, b: 248 },
    glow: { r: 224, g: 242, b: 254 },
  };
}

/**
 * Style 1 — Eclipse Pitch-Black Space + Whisper-Faint Tilted Milky Way + Crisp Pinpoint Fireflies:
 * - True pitch-black cosmic void (#010205) with ZERO bright glare spotlight behind AI Core!
 * - Eclipse dark halo directly behind AI Core so the 3 concentric rings & Raphael hexes pop with maximum contrast.
 * - Ultra-subtle tilted Milky Way band (3%–5% opacity) + 270 crisp 3-layer parallax stars.
 * - 46 diamond-sharp pinpoint luminous fireflies (no muddy bokeh blobs) reacting to voice & Phase 06 chain shatter.
 */
export const CosmicSpaceBackdrop: React.FC<CosmicSpaceBackdropProps> = ({
  phase,
  voiceEnergy,
  chainStage,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const voiceRef = useRef(voiceEnergy);
  const chainStageRef = useRef(chainStage);
  const blastTriggeredRef = useRef(false);

  phaseRef.current = phase;
  voiceRef.current = voiceEnergy;
  chainStageRef.current = chainStage;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();

    // Seed 270 razor-crisp stars: 65% uniform cosmos + 35% softly clustered along the tilted Milky Way diagonal
    const stars: Star[] = Array.from({ length: 270 }, (_, idx) => {
      const alongMilkyWay = idx >= 175;
      let sx: number;
      let sy: number;
      if (alongMilkyWay) {
        const u = Math.random(); // 0 (bottom-left) -> 1 (top-right)
        const spread = (Math.random() - 0.5 + (Math.random() - 0.5)) * height * 0.22;
        sx = u * width;
        sy = (1 - u) * height * 0.92 + height * 0.04 + spread;
      } else {
        sx = Math.random() * width;
        sy = Math.random() * height;
      }

      const layerRoll = idx % 12;
      const depth = layerRoll < 6 ? 0.24 : layerRoll < 10 ? 0.58 : 0.95;
      return {
        x: sx,
        y: sy,
        depth,
        radius:
          depth < 0.35
            ? 0.45 + Math.random() * 0.45
            : depth < 0.75
              ? 0.75 + Math.random() * 0.55
              : 1.05 + Math.random() * 0.7,
        baseAlpha: 0.22 + depth * 0.56,
        twinkleSpeed: 0.9 + Math.random() * 2.2,
        twinklePhase: Math.random() * Math.PI * 2,
        hasFlare: depth > 0.9 && idx % 4 === 0,
        tint: idx % 6 === 0 ? 'primary' : idx % 9 === 0 ? 'secondary' : 'white',
      };
    });

    // Seed 46 crisp pinpoint fireflies (tiny bright star-sparks, ZERO large hazy circles!)
    const motes: FireflyMote[] = Array.from({ length: 46 }, (_, idx) => {
      const angle = Math.random() * Math.PI * 2;
      const dist = 140 + Math.random() * Math.max(width, height) * 0.5;
      return {
        x: Math.max(20, Math.min(width - 20, width * 0.5 + Math.cos(angle) * dist)),
        y: Math.max(20, Math.min(height - 20, height * 0.48 + Math.sin(angle) * dist)),
        vx: (Math.random() - 0.5) * 12,
        vy: -5 - Math.random() * 11,
        coreRadius: 0.9 + Math.random() * 1.25,
        phase: Math.random() * Math.PI * 2,
        driftFreq: 0.55 + Math.random() * 1.15,
        alpha: 0.55 + Math.random() * 0.42,
        tone: idx % 3 === 0 ? 'primary' : idx % 3 === 1 ? 'secondary' : 'white',
      };
    });

    const shootingStars: ShootingStar[] = [];
    let nextMeteorAt = performance.now() + 3000 + Math.random() * 2600;

    // Smooth mouse parallax (-1..1)
    const mouse = { tx: 0, ty: 0, x: 0, y: 0 };
    const onMouseMove = (e: MouseEvent) => {
      mouse.tx = (e.clientX / Math.max(width, 1) - 0.5) * 2;
      mouse.ty = (e.clientY / Math.max(height, 1) - 0.5) * 2;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });

    const initPal = getTargetPalette(phaseRef.current);
    const curPrimary: RGB = { ...initPal.primary };
    const curSecondary: RGB = { ...initPal.secondary };
    const curGlow: RGB = { ...initPal.glow };
    let warpFactor = 0;

    let rafId = 0;
    let prevTs = performance.now();

    const drawFourPointStar = (cx: number, cy: number, arm: number, color: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(cx - arm, cy);
      ctx.lineTo(cx + arm, cy);
      ctx.moveTo(cx, cy - arm);
      ctx.lineTo(cx, cy + arm);
      ctx.stroke();
      ctx.restore();
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
      prevTs = now;
      const tSec = now * 0.001;

      const curPhase = phaseRef.current;
      const vEnergy = voiceRef.current;
      const cStage = chainStageRef.current;

      const targetPal = getTargetPalette(curPhase);
      const colorStep = Math.min(1, dt * 3.0);
      lerpRgb(curPrimary, targetPal.primary, colorStep);
      lerpRgb(curSecondary, targetPal.secondary, colorStep);
      lerpRgb(curGlow, targetPal.glow, colorStep);

      const pRgb = `${Math.round(curPrimary.r)}, ${Math.round(curPrimary.g)}, ${Math.round(curPrimary.b)}`;
      const sRgb = `${Math.round(curSecondary.r)}, ${Math.round(curSecondary.g)}, ${Math.round(curSecondary.b)}`;
      const gRgb = `${Math.round(curGlow.r)}, ${Math.round(curGlow.g)}, ${Math.round(curGlow.b)}`;

      mouse.x = lerp(mouse.x, mouse.tx, Math.min(1, dt * 3.2));
      mouse.y = lerp(mouse.y, mouse.ty, Math.min(1, dt * 3.2));

      const targetWarp = !prefersReducedMotion && (curPhase === 3 || curPhase === 7) ? 1 : 0;
      warpFactor = lerp(warpFactor, targetWarp, Math.min(1, dt * 2.8));

      const coreX = width * 0.5;
      const coreY = curPhase === 2 ? height * 0.28 : height * 0.42;

      // One-shot outward shockwave blast on Phase 06 Chain Shatter!
      if (cStage === 'SHATTERED' && !blastTriggeredRef.current) {
        blastTriggeredRef.current = true;
        for (const m of motes) {
          const dx = m.x - coreX;
          const dy = m.y - coreY;
          const d = Math.max(30, Math.hypot(dx, dy));
          const impulse = Math.max(105, 380 - d * 0.44);
          m.vx += (dx / d) * impulse;
          m.vy += (dy / d) * impulse;
        }
      } else if (cStage !== 'SHATTERED') {
        blastTriggeredRef.current = false;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. TRUE PITCH-BLACK DEEP SPACE BASE (Zero glare, pure obsidian void)
      ctx.fillStyle = '#010206';
      ctx.fillRect(0, 0, width, height);

      // 2. WHISPER-FAINT TILTED MILKY WAY BAND (3%–5% subtle diagonal cosmic dust — NEVER glaring!)
      ctx.save();
      ctx.translate(width * 0.5 - mouse.x * 10, height * 0.5 - mouse.y * 8);
      ctx.rotate(-0.46); // Diagonal bottom-left -> top-right galaxy ribbon
      const bandGrad = ctx.createLinearGradient(0, -height * 0.26, 0, height * 0.26);
      bandGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      bandGrad.addColorStop(0.32, `rgba(${sRgb}, 0.032)`);
      bandGrad.addColorStop(0.5, `rgba(${pRgb}, 0.048)`);
      bandGrad.addColorStop(0.68, `rgba(${sRgb}, 0.028)`);
      bandGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(-width * 0.9, -height * 0.28, width * 1.8, height * 0.56);
      ctx.restore();

      // 3. 270 RAZOR-CRISP 3-LAYER PARALLAX STARS (+ Warp Streaks in Phase 03 & Phase 07)
      for (const st of stars) {
        if (!prefersReducedMotion) {
          const dx = st.x - coreX;
          const dy = st.y - coreY;
          if (warpFactor > 0.04) {
            const dist = Math.max(12, Math.hypot(dx, dy));
            const speed = (145 + st.depth * 290) * warpFactor * dt;
            st.x += (dx / dist) * speed;
            st.y += (dy / dist) * speed;
            if (st.x < -20 || st.x > width + 20 || st.y < -20 || st.y > height + 20) {
              const a = Math.random() * Math.PI * 2;
              const r0 = 35 + Math.random() * 140;
              st.x = coreX + Math.cos(a) * r0;
              st.y = coreY + Math.sin(a) * r0;
            }
          } else {
            st.y -= st.depth * 2.8 * dt;
            if (st.y < -6) {
              st.y = height + 6;
              st.x = Math.random() * width;
            }
          }
        }

        const px = st.x - mouse.x * st.depth * 18;
        const py = st.y - mouse.y * st.depth * 14;
        const twinkle = 0.48 + 0.52 * Math.sin(tSec * st.twinkleSpeed + st.twinklePhase);
        const alpha = Math.min(0.95, st.baseAlpha * twinkle);
        const starColor =
          st.tint === 'primary' ? `rgb(${pRgb})` : st.tint === 'secondary' ? `rgb(${sRgb})` : '#f8fafc';

        if (warpFactor > 0.1) {
          const dx = px - coreX;
          const dy = py - coreY;
          const dist = Math.max(12, Math.hypot(dx, dy));
          const streak = (7 + st.depth * 24) * warpFactor;
          ctx.save();
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = starColor;
          ctx.lineWidth = Math.max(0.75, st.radius * 0.85);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - (dx / dist) * streak, py - (dy / dist) * streak);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = starColor;
          ctx.beginPath();
          ctx.arc(px, py, st.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (st.hasFlare && twinkle > 0.74) {
            drawFourPointStar(px, py, st.radius * 4.2, starColor, alpha * 0.65);
          }
        }
      }

      // 5. SUBTLE DISTANT SHOOTING STARS (~every 4.8–7.4s)
      if (!prefersReducedMotion && now >= nextMeteorAt && warpFactor < 0.25) {
        nextMeteorAt = now + 4800 + Math.random() * 2600;
        const fromLeft = Math.random() < 0.5;
        shootingStars.push({
          x: fromLeft ? width * (0.06 + Math.random() * 0.38) : width * (0.58 + Math.random() * 0.34),
          y: height * (0.04 + Math.random() * 0.22),
          vx: (fromLeft ? 1 : -1) * (460 + Math.random() * 200),
          vy: 190 + Math.random() * 120,
          len: 82 + Math.random() * 58,
          life: 0,
          maxLife: 0.72 + Math.random() * 0.3,
        });
      }

      for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
        const s = shootingStars[i]!;
        s.life += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life >= s.maxLife) {
          shootingStars.splice(i, 1);
          continue;
        }
        const progress = s.life / s.maxLife;
        const fade = progress < 0.18 ? progress / 0.18 : 1 - (progress - 0.18) / 0.82;
        const speed = Math.hypot(s.vx, s.vy);
        const tailX = s.x - (s.vx / speed) * s.len;
        const tailY = s.y - (s.vy / speed) * s.len;

        const sg = ctx.createLinearGradient(s.x, s.y, tailX, tailY);
        sg.addColorStop(0, `rgba(255, 255, 255, ${(fade * 0.92).toFixed(3)})`);
        sg.addColorStop(0.28, `rgba(${gRgb}, ${(fade * 0.45).toFixed(3)})`);
        sg.addColorStop(1, `rgba(${pRgb}, 0)`);
        ctx.save();
        ctx.strokeStyle = sg;
        ctx.lineWidth = 1.25;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
        ctx.restore();
      }

      // 6. 46 CRISP PINPOINT LUMINOUS FIREFLIES (Sharp diamond sparks, ZERO hazy blotches!)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      for (const m of motes) {
        if (!prefersReducedMotion) {
          if (curPhase === 1) {
            const dx = coreX - m.x;
            const dy = coreY - m.y;
            const dist = Math.max(70, Math.hypot(dx, dy));
            m.vx += (dx / dist) * 24 * dt;
            m.vy += (dy / dist) * 24 * dt;
          }
          m.vx += Math.sin(tSec * m.driftFreq + m.phase) * 9 * dt;
          m.vy += (Math.cos(tSec * m.driftFreq * 0.8 + m.phase) * 7 - 2.0) * dt;
          m.vx *= Math.pow(0.96, dt * 60);
          m.vy *= Math.pow(0.96, dt * 60);
          m.x += m.vx * dt;
          m.y += m.vy * dt;

          if (m.x < -24) m.x = width + 24;
          if (m.x > width + 24) m.x = -24;
          if (m.y < -24) m.y = height + 24;
          if (m.y > height + 24) m.y = -24;
        }
      }

      // Ultra-delicate Constellation Filaments connecting close motes
      ctx.lineWidth = 0.55;
      for (let i = 0; i < motes.length; i += 1) {
        const a = motes[i]!;
        const ax = a.x - mouse.x * 12;
        const ay = a.y - mouse.y * 10;
        for (let j = i + 1; j < motes.length; j += 1) {
          const b = motes[j]!;
          const bx = b.x - mouse.x * 12;
          const by = b.y - mouse.y * 10;
          const d = Math.hypot(ax - bx, ay - by);
          if (d < 105) {
            const lineAlpha = (1 - d / 105) * (0.085 + vEnergy * 0.06);
            ctx.strokeStyle = `rgba(${pRgb}, ${lineAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
        }
      }

      // Crisp Pinpoint Luminous Fireflies (tight glowing rim + razor-bright white center)
      for (const m of motes) {
        const mx = m.x - mouse.x * 12;
        const my = m.y - mouse.y * 10;
        const distToCore = Math.hypot(mx - coreX, my - coreY);
        const voiceBoost = distToCore < 220 ? vEnergy * (1 - distToCore / 220) * 0.45 : 0;
        const pulse = 0.62 + 0.38 * Math.sin(tSec * (1.6 + m.driftFreq) + m.phase);
        const behindForm =
          curPhase === 2 &&
          Math.abs(mx - width * 0.5) < 260 &&
          my > height * 0.44 &&
          my < height * 0.88;
        const alpha = Math.min(1, (m.alpha * pulse + voiceBoost) * (behindForm ? 0.3 : 1));
        const rgb = m.tone === 'primary' ? pRgb : m.tone === 'secondary' ? sRgb : gRgb;

        // Compact crisp colored halo (max ~5.5px — NEVER blurry bokeh!)
        const rHalo = m.coreRadius * (2.6 + voiceBoost * 0.9);
        const halo = ctx.createRadialGradient(mx, my, 0, mx, my, rHalo);
        halo.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
        halo.addColorStop(0.38, `rgba(${rgb}, ${(alpha * 0.65).toFixed(3)})`);
        halo.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(mx, my, rHalo, 0, Math.PI * 2);
        ctx.fill();

        // Razor-sharp incandescent pinpoint center
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, alpha * 1.1).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(0.65, m.coreRadius * 0.58), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, []);

  return <canvas ref={canvasRef} className="ai-cosmic-canvas" aria-hidden="true" />;
};
