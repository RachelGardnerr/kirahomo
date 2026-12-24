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

// 透明无背景精抠三表情 PNG 人物立绘（像素级同位严格对齐）
const KIRA_EXPRESSIONS: Record<ExpressionKey, string> = {
  normal: './assets/kira-normal.png',
  shy: './assets/kira-shy.png',
  talk: './assets/kira-talk.png',
};

// 纯透明无背景二次元浮动人物引擎：
// 无方框、无背景底色，仅保留精致人物本尊悬浮，带柔和轮廓微光、自然眨眼、语音真实唇动与柔顺阻尼视差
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

  // 1. 柔和阻尼鼠标跟随（极轻柔自然的人物微倾与呼吸，零生硬机械感）
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 520));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 460));
      targetTiltRef.current = { x: nx, y: ny };
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let raf = 0;
    const tick = () => {
      const cur = currentTiltRef.current;
      const tgt = targetTiltRef.current;
      cur.x += (tgt.x - cur.x) * 0.08;
      cur.y += (tgt.y - cur.y) * 0.08;
      setTilt({ x: cur.x, y: cur.y });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  // 2. 自然周期眨眼
  useEffect(() => {
    if (isCustom) return;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          schedule();
        }, 160);
      }, 3200 + Math.random() * 2600);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [isCustom]);

  // 3. 新台词短促元气口型脉冲
  useEffect(() => {
    if (pulseCount === 0) return;
    setSoftTalkPulse(true);
    const t = window.setTimeout(() => setSoftTalkPulse(false), 1500);
    return () => window.clearTimeout(t);
  }, [pulseCount]);

  // 4. 语音播报真实原画口型交替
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
        x: 24 + idx * 24 + (Math.random() * 10 - 5),
        y: zone === 'head' ? 14 : zone === 'ear' ? 24 : 54,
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
    window.setTimeout(() => setJumpBoost(false), 450);

    if (!isCustom) {
      const nextExpr: ExpressionKey = zone === 'head' ? 'shy' : 'talk';
      setTouchMood(nextExpr);
      window.setTimeout(() => setTouchMood(null), 2200);
    }

    spawnSparks(zone);
    onTouchZone(zone);
  };

  const activeExpr: ExpressionKey = (() => {
    if (touchMood) return touchMood;
    if (isBlinking) return 'shy';
    if (talkMouthFrame) return 'talk';
    if (mood === 'excited' || mood === 'calm') return 'shy';
    return 'normal';
  })();

  const rotY = tilt.x * 7.5;
  const rotX = -tilt.y * 5.0;
  const rotZ = tilt.x * 1.8;

  return (
    <div
      ref={stageRef}
      className={`kira-cutout-stage ${jumpBoost ? 'hop' : ''} ${isSpeaking ? 'speaking' : ''} ${
        isCustom ? 'is-custom' : ''
      }`}
    >
      <div
        className="kira-cutout-figure"
        style={{
          transform: `perspective(620px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(
            2
          )}deg) rotateZ(${rotZ.toFixed(2)}deg)`,
        }}
      >
        {isCustom ? (
          <img
            src={customAvatar}
            alt={mascotName}
            className="kira-cutout-img custom-round active"
            draggable={false}
          />
        ) : (
          (Object.keys(KIRA_EXPRESSIONS) as ExpressionKey[]).map((key) => (
            <img
              key={key}
              src={KIRA_EXPRESSIONS[key]}
              alt={mascotName}
              className={`kira-cutout-img ${activeExpr === key ? 'active' : ''}`}
              draggable={false}
            />
          ))
        )}

        {/* 说话时右下柔和音波浮标 */}
        {isSpeaking && (
          <div className="cutout-voice-eq" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
        )}

        {/* 隐形分部位触摸热区：摸头 / 戳猫耳 / 互动 */}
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
