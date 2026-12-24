import React, { useEffect, useRef, useState } from 'react';
import type { MascotMood } from '../types/mihomo';

interface AnimeLive2DStageProps {
  mood: MascotMood;
  isSpeaking: boolean;
  customAvatar: string;
  mascotName: string;
  pulseCount: number;
  onTouchZone: (zone: 'head' | 'ear' | 'body') => void;
}

interface FloatingSpark {
  id: number;
  x: number;
  y: number;
  symbol: string;
}

type ExpressionKey = 'normal' | 'shy' | 'talk';

const KIRA_EXPRESSIONS: Record<ExpressionKey, string> = {
  normal: './assets/kira-mascot.jpg',
  shy: './assets/kira-shy.jpg',
  talk: './assets/kira-talk.jpg',
};

// 绝美 2.5D 多表情二次元亚克力立牌引擎
// 基于 3 张像素级精准对齐的精绘原画实现：自然真实眨眼、语音口型交替、情绪变脸、柔顺弹簧呼吸与 3D 视差光晕
export const AnimeLive2DStage: React.FC<AnimeLive2DStageProps> = ({
  mood,
  isSpeaking,
  customAvatar,
  mascotName,
  pulseCount,
  onTouchZone,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const targetTiltRef = useRef({ x: 0, y: 0 });
  const currentTiltRef = useRef({ x: 0, y: 0 });
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const [isBlinking, setIsBlinking] = useState(false);
  const [talkMouthFrame, setTalkMouthFrame] = useState(false);
  const [softTalkPulse, setSoftTalkPulse] = useState(false);
  const [touchMood, setTouchMood] = useState<ExpressionKey | null>(null);
  const [jumpBoost, setJumpBoost] = useState(false);
  const [sparks, setSparks] = useState<FloatingSpark[]>([]);
  const sparkIdRef = useRef(0);

  const isCustom = Boolean(customAvatar.trim());

  // 1. 柔顺阻尼鼠标 3D 视差追踪（微幅优雅响应，不生硬抖动）
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 480));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 420));
      targetTiltRef.current = { x: nx, y: ny };
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let raf = 0;
    const tick = () => {
      const cur = currentTiltRef.current;
      const tgt = targetTiltRef.current;
      // 柔和的阻尼插值系数 0.085，像丝绸一样顺滑
      cur.x += (tgt.x - cur.x) * 0.085;
      cur.y += (tgt.y - cur.y) * 0.085;
      setTilt({ x: cur.x, y: cur.y });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  // 2. 自然周期随机眨眼（每 3.2~5.8 秒柔和眨眼一次）
  useEffect(() => {
    if (isCustom) return;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          schedule();
        }, 165);
      }, 3200 + Math.random() * 2600);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [isCustom]);

  // 3. 每次更新台词时触发短促温柔的说话微动（即使静音也能看到她开心说话的表情）
  useEffect(() => {
    if (pulseCount === 0) return;
    setSoftTalkPulse(true);
    const t = window.setTimeout(() => setSoftTalkPulse(false), 1550);
    return () => window.clearTimeout(t);
  }, [pulseCount]);

  // 4. 说话期间按节拍在 normal 与 talk 原画间柔和交替（真·原画级自然口型同步）
  useEffect(() => {
    if (isCustom || (!isSpeaking && !softTalkPulse)) {
      setTalkMouthFrame(false);
      return;
    }
    setTalkMouthFrame(true);
    const interval = window.setInterval(() => {
      setTalkMouthFrame((prev) => !prev);
    }, isSpeaking ? 190 : 240);
    return () => window.clearInterval(interval);
  }, [isCustom, isSpeaking, softTalkPulse]);

  const spawnSparks = (zone: 'head' | 'ear' | 'body') => {
    const symbols =
      zone === 'head'
        ? ['💗', '✨', '🌸']
        : zone === 'ear'
        ? ['♪', '♫', '🩵']
        : ['✦', '🌟', '💫'];
    const batch: FloatingSpark[] = symbols.map((symbol, idx) => {
      sparkIdRef.current += 1;
      return {
        id: sparkIdRef.current,
        x: 26 + idx * 24 + (Math.random() * 10 - 5),
        y: zone === 'head' ? 16 : zone === 'ear' ? 28 : 58,
        symbol,
      };
    });
    setSparks((prev) => [...prev.slice(-6), ...batch]);
    window.setTimeout(() => {
      setSparks((prev) => prev.filter((s) => !batch.some((b) => b.id === s.id)));
    }, 900);
  };

  const triggerZone = (zone: 'head' | 'ear' | 'body', e: React.MouseEvent) => {
    e.stopPropagation();
    setJumpBoost(true);
    window.setTimeout(() => setJumpBoost(false), 460);

    if (!isCustom) {
      const nextExpr: ExpressionKey = zone === 'head' ? 'shy' : 'talk';
      setTouchMood(nextExpr);
      window.setTimeout(() => setTouchMood(null), 2200);
    }

    spawnSparks(zone);
    onTouchZone(zone);
  };

  // 计算当前应呈现的原画表情层
  const activeExpr: ExpressionKey = (() => {
    if (touchMood) return touchMood;
    if (isBlinking) return 'shy';
    if (talkMouthFrame) return 'talk';
    if (mood === 'excited' || mood === 'calm') return 'shy';
    return 'normal';
  })();

  const rotY = tilt.x * 8.5;
  const rotX = -tilt.y * 6.5;
  const shiftX = tilt.x * 3.5;
  const shiftY = tilt.y * 2.5;

  return (
    <div
      ref={stageRef}
      className={`kira-standee-wrap ${jumpBoost ? 'hop' : ''} ${isSpeaking ? 'speaking' : ''}`}
    >
      <div
        className="kira-standee-card"
        style={{
          transform: `perspective(560px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(
            2
          )}deg)`,
        }}
      >
        {/* 顶部星光饰角 */}
        <span className="standee-corner-star" aria-hidden="true">
          ✦
        </span>

        {/* 预加载三层同位精绘原画：丝滑叠化切换表情，零闪屏、零错位 */}
        <div
          className="kira-portrait-layers"
          style={{
            transform: `scale(1.06) translate(${(-shiftX).toFixed(1)}px, ${(-shiftY).toFixed(
              1
            )}px)`,
          }}
        >
          {isCustom ? (
            <img src={customAvatar} alt={mascotName} className="kira-layer active" draggable={false} />
          ) : (
            (Object.keys(KIRA_EXPRESSIONS) as ExpressionKey[]).map((key) => (
              <img
                key={key}
                src={KIRA_EXPRESSIONS[key]}
                alt={mascotName}
                className={`kira-layer ${activeExpr === key ? 'active' : ''}`}
                draggable={false}
              />
            ))
          )}
        </div>

        {/* 动态玻璃高光扫光层 */}
        <div
          className="standee-sheen"
          style={{
            background: `radial-gradient(circle at ${50 + tilt.x * 40}% ${
              32 + tilt.y * 34
            }%, rgba(255, 255, 255, 0.32), transparent 60%)`,
          }}
        />

        {/* 底部柔和渐变名称条 + 声波指示 */}
        <div className="standee-bottom-tint">
          {isSpeaking ? (
            <div className="standee-eq" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </div>
          ) : (
            <span className="standee-hint">摸摸头试试~</span>
          )}
        </div>

        {/* 隐形分部位触摸热区：头顶摸头 / 猫耳耳机 / 脸颊与身体 */}
        <button
          type="button"
          className="touch-zone zone-head"
          onClick={(e) => triggerZone('head', e)}
          aria-label="摸摸看板娘的头"
          title="摸摸头 💗"
        />
        <button
          type="button"
          className="touch-zone zone-ear-left"
          onClick={(e) => triggerZone('ear', e)}
          aria-label="轻戳左侧猫耳耳机"
          title="戳戳猫耳耳机 🎧"
        />
        <button
          type="button"
          className="touch-zone zone-ear-right"
          onClick={(e) => triggerZone('ear', e)}
          aria-label="轻戳右侧猫耳耳机"
          title="戳戳猫耳耳机 🎧"
        />
        <button
          type="button"
          className="touch-zone zone-body"
          onClick={(e) => triggerZone('body', e)}
          aria-label="和看板娘打招呼"
          title="点击互动 ✨"
        />
      </div>

      {/* 触摸互动飘浮粒子 */}
      {sparks.map((s) => (
        <span key={s.id} className="touch-spark" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
          {s.symbol}
        </span>
      ))}
    </div>
  );
};
