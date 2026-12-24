import React, { useEffect, useRef } from 'react';
import type { ThemeId } from '../types/mihomo';

interface SakuraParticlesProps {
  theme: ThemeId;
  enabled: boolean;
}

interface Petal {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  angle: number;
  spin: number;
  opacity: number;
  kind: 'petal' | 'star';
  twinklePhase: number;
  color: string;
}

// 轻量高性能 Canvas 二次元飘落樱花 + 闪烁星尘特效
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

    const paletteByTheme: Record<ThemeId, string[]> = {
      starlight: ['#ffb3d9', '#ffcce6', '#bae6fd', '#ddd6fe', '#ffffff'],
      sakura: ['#ff8fb8', '#ffb3d1', '#ffd6e7', '#fda4af', '#fff1f5'],
      'cyber-berry': ['#ff5ca8', '#38bdf8', '#c084fc', '#f472b6', '#67e8f9'],
    };

    const colors = paletteByTheme[theme];
    const count = 34;

    const createParticle = (initialY?: number): Petal => {
      const isStar = theme !== 'sakura' && Math.random() > 0.52;
      return {
        x: Math.random() * width,
        y: initialY ?? -20 - Math.random() * 120,
        size: isStar ? 2.5 + Math.random() * 4.5 : 5 + Math.random() * 7,
        speedY: isStar ? 0.18 + Math.random() * 0.35 : 0.45 + Math.random() * 0.85,
        speedX: isStar ? (Math.random() - 0.5) * 0.2 : -0.35 + Math.random() * 0.9,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.025,
        opacity: isStar ? 0.35 + Math.random() * 0.55 : 0.4 + Math.random() * 0.45,
        kind: isStar ? 'star' : 'petal',
        twinklePhase: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
      };
    };

    const particles: Petal[] = Array.from({ length: count }, () =>
      createParticle(Math.random() * height)
    );

    const drawPetal = (p: Petal) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      // 精致樱花瓣曲线
      ctx.moveTo(0, -p.size);
      ctx.bezierCurveTo(p.size * 0.8, -p.size * 0.55, p.size * 0.85, p.size * 0.65, 0, p.size);
      ctx.bezierCurveTo(-p.size * 0.85, p.size * 0.65, -p.size * 0.8, -p.size * 0.55, 0, -p.size);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawStar = (p: Petal) => {
      const twinkle = 0.45 + 0.55 * Math.sin(p.twinklePhase);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = p.opacity * twinkle;
      ctx.fillStyle = p.color;
      const r = p.size;
      ctx.beginPath();
      // 四角星芒
      ctx.moveTo(0, -r * 1.4);
      ctx.quadraticCurveTo(r * 0.25, -r * 0.25, r * 1.4, 0);
      ctx.quadraticCurveTo(r * 0.25, r * 0.25, 0, r * 1.4);
      ctx.quadraticCurveTo(-r * 0.25, r * 0.25, -r * 1.4, 0);
      ctx.quadraticCurveTo(-r * 0.25, -r * 0.25, 0, -r * 1.4);
      ctx.closePath();
      ctx.fill();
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

        if (p.y > height + 30 || p.x > width + 40 || p.x < -40) {
          particles[i] = createParticle();
        }

        if (p.kind === 'star') {
          drawStar(p);
        } else {
          drawPetal(p);
        }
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
