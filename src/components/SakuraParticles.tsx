import React, { useEffect, useRef } from 'react';
import type { ThemeId } from '../types/mihomo';

interface SakuraParticlesProps {
  theme: ThemeId;
  enabled: boolean;
}

type ParticleKind = 'petal' | 'star' | 'diamond' | 'bubble' | 'note' | 'leaf';

interface Particle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  angle: number;
  spin: number;
  opacity: number;
  kind: ParticleKind;
  twinklePhase: number;
  color: string;
}

// 轻量高性能 Canvas 二次元主题专属粒子特效（支持全部 6 套主题）
export const SakuraParticles: React.FC<SakuraParticlesProps> = ({ theme, enabled }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const configByTheme: Record<
      ThemeId,
      { colors: string[]; kinds: ParticleKind[]; upward?: boolean }
    > = {
      starlight: {
        colors: ['#ffb3d9', '#ffcce6', '#bae6fd', '#ddd6fe', '#ffffff'],
        kinds: ['petal', 'star'],
      },
      sakura: {
        colors: ['#ff8fb8', '#ffb3d1', '#ffd6e7', '#fda4af', '#fff1f5'],
        kinds: ['petal'],
      },
      'cyber-berry': {
        colors: ['#ff5ca8', '#38bdf8', '#c084fc', '#f472b6', '#67e8f9'],
        kinds: ['star', 'diamond'],
      },
      'miku-breeze': {
        colors: ['#06b6d4', '#14b8a6', '#38bdf8', '#2dd4bf', '#ffffff'],
        kinds: ['bubble', 'note'],
        upward: true,
      },
      'sunset-vermilion': {
        colors: ['#fde047', '#fdba74', '#fb7185', '#f472b6', '#fff7ed'],
        kinds: ['petal', 'star'],
      },
      'matcha-kyoto': {
        colors: ['#22c55e', '#4ade80', '#84cc16', '#facc15', '#86efac'],
        kinds: ['leaf', 'star'],
      },
    };

    const themeCfg = configByTheme[theme] || configByTheme.starlight;
    const count = 34;

    const createParticle = (initialY?: number): Particle => {
      const kind = themeCfg.kinds[Math.floor(Math.random() * themeCfg.kinds.length)];
      const isUp = Boolean(themeCfg.upward);
      const y =
        initialY ??
        (isUp ? height + 20 + Math.random() * 100 : -20 - Math.random() * 120);
      return {
        x: Math.random() * width,
        y,
        size:
          kind === 'star' || kind === 'diamond'
            ? 3 + Math.random() * 4.5
            : kind === 'note'
            ? 12 + Math.random() * 7
            : 5 + Math.random() * 7,
        speedY: isUp
          ? -(0.4 + Math.random() * 0.7)
          : kind === 'star'
          ? 0.2 + Math.random() * 0.35
          : 0.45 + Math.random() * 0.85,
        speedX: kind === 'star' ? (Math.random() - 0.5) * 0.2 : -0.35 + Math.random() * 0.9,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.025,
        opacity: 0.36 + Math.random() * 0.48,
        kind,
        twinklePhase: Math.random() * Math.PI * 2,
        color: themeCfg.colors[Math.floor(Math.random() * themeCfg.colors.length)],
      };
    };

    const particles: Particle[] = Array.from({ length: count }, () =>
      createParticle(Math.random() * height)
    );

    const drawParticle = (p: Particle) => {
      const twinkle = 0.55 + 0.45 * Math.sin(p.twinklePhase);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.kind === 'note' || p.kind === 'bubble' ? 0 : p.angle);
      ctx.globalAlpha = p.kind === 'star' ? p.opacity * twinkle : p.opacity;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;

      if (p.kind === 'petal') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.bezierCurveTo(p.size * 0.8, -p.size * 0.55, p.size * 0.85, p.size * 0.65, 0, p.size);
        ctx.bezierCurveTo(-p.size * 0.85, p.size * 0.65, -p.size * 0.8, -p.size * 0.55, 0, -p.size);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'leaf') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.45);
        ctx.quadraticCurveTo(p.size * 0.65, 0, 0, p.size * 1.45);
        ctx.quadraticCurveTo(-p.size * 0.65, 0, 0, -p.size * 1.45);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'star') {
        const r = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.4);
        ctx.quadraticCurveTo(r * 0.25, -r * 0.25, r * 1.4, 0);
        ctx.quadraticCurveTo(r * 0.25, r * 0.25, 0, r * 1.4);
        ctx.quadraticCurveTo(-r * 0.25, r * 0.25, -r * 1.4, 0);
        ctx.quadraticCurveTo(-r * 0.25, -r * 0.25, 0, -r * 1.4);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'diamond') {
        const r = p.size * 1.15;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.75, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.75, 0);
        ctx.closePath();
        ctx.stroke();
      } else if (p.kind === 'bubble') {
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = p.opacity * 0.35;
        ctx.fill();
      } else if (p.kind === 'note') {
        ctx.font = `700 ${Math.round(p.size)}px sans-serif`;
        ctx.fillText(p.twinklePhase % 2 > 1 ? '♪' : '♫', 0, 0);
      }

      ctx.restore();
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.y += p.speedY;
        p.x += p.speedX + Math.sin(p.y * 0.012 + i) * 0.35;
        p.angle += p.spin;
        p.twinklePhase += 0.035;

        const outOfBounds = themeCfg.upward
          ? p.y < -35 || p.x > width + 40 || p.x < -40
          : p.y > height + 30 || p.x > width + 40 || p.x < -40;

        if (outOfBounds) {
          particles[i] = createParticle();
        }
        drawParticle(p);
      }
      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, [theme, enabled]);

  if (!enabled) return null;

  return <canvas ref={canvasRef} className="sakura-canvas" aria-hidden="true" />;
};
