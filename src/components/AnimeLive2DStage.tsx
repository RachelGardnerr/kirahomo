import React, { useEffect, useRef, useState } from 'react';
import type { MascotMode, MascotMood } from '../types/mihomo';

interface AnimeLive2DStageProps {
  mode: MascotMode;
  mood: MascotMood;
  isSpeaking: boolean;
  avatarSrc: string;
  mascotName: string;
  onTouchZone: (zone: 'head' | 'ear' | 'body') => void;
}

interface FloatingSpark {
  id: number;
  x: number;
  y: number;
  symbol: string;
}

// Live2D 风格动态交互看板娘舞台（支持矢量骨骼物理跟随 + 眨眼 + 唇动同步 + 2.5D 原画视差双形态）
export const AnimeLive2DStage: React.FC<AnimeLive2DStageProps> = ({
  mode,
  mood,
  isSpeaking,
  avatarSrc,
  mascotName,
  onTouchZone,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);

  // 平滑物理追踪状态
  const targetLookRef = useRef({ x: 0, y: 0 });
  const currentLookRef = useRef({ x: 0, y: 0 });
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [bounce, setBounce] = useState(0);
  const [blushBoost, setBlushBoost] = useState(false);
  const [sparks, setSparks] = useState<FloatingSpark[]>([]);
  const sparkIdRef = useRef(0);

  // 全局鼠标视线追踪 + 弹簧惯性平滑插值
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.42;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 320));
      targetLookRef.current = { x: nx, y: ny };
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let frame = 0;
    let t = 0;
    const loop = () => {
      t += 0.05;
      const cur = currentLookRef.current;
      const tgt = targetLookRef.current;
      cur.x += (tgt.x - cur.x) * 0.12;
      cur.y += (tgt.y - cur.y) * 0.12;

      setLook({ x: cur.x, y: cur.y });
      setBounce((prev) => (Math.abs(prev) < 0.02 ? 0 : prev * 0.84));

      if (isSpeaking) {
        const wave = 0.35 + 0.65 * Math.abs(Math.sin(t * 3.1) * Math.cos(t * 1.4));
        setMouthOpen(wave);
      } else {
        setMouthOpen((prev) => (prev < 0.02 ? 0 : prev * 0.72));
      }

      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.cancelAnimationFrame(frame);
    };
  }, [isSpeaking]);

  // 自然随机眨眼定时器
  useEffect(() => {
    let timer = 0;
    const scheduleBlink = () => {
      const delay = 2600 + Math.random() * 2800;
      timer = window.setTimeout(() => {
        setBlink(true);
        window.setTimeout(() => {
          setBlink(false);
          scheduleBlink();
        }, 145);
      }, delay);
    };
    scheduleBlink();
    return () => window.clearTimeout(timer);
  }, []);

  const spawnSparks = (zone: 'head' | 'ear' | 'body') => {
    const symbols =
      zone === 'head'
        ? ['💗', '✨', '🌸']
        : zone === 'ear'
        ? ['♪', '♫', '⚡']
        : ['✦', '🌟', '💫'];
    const batch: FloatingSpark[] = symbols.map((symbol, idx) => {
      sparkIdRef.current += 1;
      return {
        id: sparkIdRef.current,
        x: 32 + idx * 20 + (Math.random() * 14 - 7),
        y: zone === 'head' ? 18 : zone === 'ear' ? 28 : 54,
        symbol,
      };
    });
    setSparks((prev) => [...prev.slice(-6), ...batch]);
    window.setTimeout(() => {
      setSparks((prev) => prev.filter((s) => !batch.some((b) => b.id === s.id)));
    }, 850);
  };

  const triggerZone = (zone: 'head' | 'ear' | 'body', e: React.MouseEvent) => {
    e.stopPropagation();
    setBounce(zone === 'head' ? 1 : -0.8);
    if (zone === 'head') {
      setBlushBoost(true);
      window.setTimeout(() => setBlushBoost(false), 1800);
    }
    spawnSparks(zone);
    onTouchZone(zone);
  };

  // 2.5D 原画视差形态
  if (mode === 'portrait') {
    const tiltY = look.x * 11;
    const tiltX = -look.y * 9;
    return (
      <div
        ref={stageRef}
        className={`live2d-portrait-wrap ${isSpeaking ? 'speaking' : ''}`}
        onClick={(e) => triggerZone('body', e)}
        title="点击与看板娘互动（可在右下角切换 Live2D 动态模式）"
      >
        <div
          className="live2d-portrait-card"
          style={{
            transform: `perspective(420px) rotateX(${tiltX.toFixed(1)}deg) rotateY(${tiltY.toFixed(
              1
            )}deg) translateY(${(-bounce * 6).toFixed(1)}px)`,
          }}
        >
          <span className="mascot-ring" />
          <img src={avatarSrc} alt={mascotName} className="live2d-portrait-img" />
          <div
            className="portrait-glint"
            style={{
              background: `radial-gradient(circle at ${50 + look.x * 35}% ${
                35 + look.y * 30
              }%, rgba(255,255,255,0.34), transparent 58%)`,
            }}
          />
          {isSpeaking && (
            <div className="voice-wave-badge" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          )}
        </div>
        {sparks.map((s) => (
          <span key={s.id} className="touch-spark" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
            {s.symbol}
          </span>
        ))}
      </div>
    );
  }

  // Live2D 交互矢量骨骼形态
  const headX = look.x * 4.2;
  const headY = look.y * 3.0 + bounce * 3.2;
  const headRot = look.x * 4.5;
  const eyeX = look.x * 3.2;
  const eyeY = look.y * 2.2;
  const hairSwing = -look.x * 6.5 - bounce * 4;
  const showBlush = blushBoost || mood === 'excited' || mood === 'happy';
  const happyEyes = (mood === 'calm' || blushBoost) && !blink;

  return (
    <div ref={stageRef} className={`live2d-stage ${isSpeaking ? 'speaking' : ''}`}>
      <svg
        viewBox="0 0 180 192"
        className="live2d-svg"
        role="img"
        aria-label={`${mascotName} Live2D 互动角色`}
      >
        <defs>
          <linearGradient id="l2dHair" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f3e8ff" />
            <stop offset="52%" stopColor="#ddd6fe" />
            <stop offset="100%" stopColor="#c4b5fd" />
          </linearGradient>
          <linearGradient id="l2dHairShade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="l2dSkin" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff7f5" />
            <stop offset="100%" stopColor="#ffe4dc" />
          </linearGradient>
          <linearGradient id="l2dEye" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284c7" />
            <stop offset="55%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#a5f3fc" />
          </linearGradient>
          <linearGradient id="l2dJacket" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>
          <linearGradient id="l2dNeon" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff7eb6" />
            <stop offset="50%" stopColor="#a78bfa" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
          <radialGradient id="l2dHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.34" />
            <stop offset="70%" stopColor="#ff7eb6" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#ff7eb6" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 柔光星穹底座光环 */}
        <circle cx="90" cy="100" r="78" fill="url(#l2dHalo)" className="l2d-breath" />

        {/* 后层双马尾（物理惯性摆动） */}
        <g
          className="l2d-breath"
          transform={`translate(${headX * 0.5}, ${headY * 0.5}) rotate(${hairSwing * 0.55} 90 78)`}
        >
          {/* 左双马尾 */}
          <path
            d="M46 72 C24 84 18 124 26 164 C35 154 44 136 52 108 Z"
            fill="url(#l2dHair)"
            stroke="#9f85e8"
            strokeWidth="1.5"
          />
          <path
            d="M36 96 C26 118 25 140 31 154"
            fill="none"
            stroke="#fff"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* 右双马尾 */}
          <path
            d="M134 72 C156 84 162 124 154 164 C145 154 136 136 128 108 Z"
            fill="url(#l2dHair)"
            stroke="#9f85e8"
            strokeWidth="1.5"
          />
          <path
            d="M144 96 C154 118 155 140 149 154"
            fill="none"
            stroke="#fff"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* 星星发饰 */}
          <circle cx="43" cy="79" r="5" fill="#38bdf8" stroke="#fff" strokeWidth="1.5" />
          <circle cx="137" cy="79" r="5" fill="#ff7eb6" stroke="#fff" strokeWidth="1.5" />
        </g>

        {/* 身体与科技风海军领外套（可点击交互区） */}
        <g
          className="l2d-breath clickable-part"
          onClick={(e) => triggerZone('body', e)}
          transform={`translate(${headX * 0.25}, ${headY * 0.25})`}
        >
          {/* 脖颈 */}
          <rect x="81" y="118" width="18" height="18" rx="7" fill="url(#l2dSkin)" />
          {/* 外套肩膀 */}
          <path
            d="M42 184 C44 146 62 132 90 132 C118 132 136 146 138 184 Z"
            fill="url(#l2dJacket)"
            stroke="#94a3b8"
            strokeWidth="1.5"
          />
          {/* 深蓝水手领 */}
          <path
            d="M64 134 L90 162 L116 134 L106 131 L90 148 L74 131 Z"
            fill="#1e294b"
            stroke="#38bdf8"
            strokeWidth="1.4"
          />
          {/* 发光青粉领结 */}
          <path d="M90 154 L81 166 L90 175 L99 166 Z" fill="url(#l2dNeon)" />
          <circle cx="90" cy="154" r="4" fill="#ffffff" stroke="#ff7eb6" strokeWidth="1.5" />
          {/* 科技肩条 */}
          <path d="M51 154 L63 145" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M129 154 L117 145" stroke="#ff7eb6" strokeWidth="2.5" strokeLinecap="round" />
        </g>

        {/* 头部骨骼组 */}
        <g
          className="l2d-breath"
          transform={`translate(${headX}, ${headY}) rotate(${headRot} 90 88)`}
        >
          {/* 猫耳科技耳机头箍与发光猫耳（独立点击彩蛋区） */}
          <g className="clickable-part" onClick={(e) => triggerZone('ear', e)}>
            <path
              d="M44 82 C44 40 136 40 136 82"
              fill="none"
              stroke="#ffffff"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M44 82 C44 40 136 40 136 82"
              fill="none"
              stroke="url(#l2dNeon)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* 左猫耳 */}
            <path
              d="M52 54 L46 24 L74 44 Z"
              fill="#ffffff"
              stroke="#64748b"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M55 48 L51 31 L67 43 Z"
              fill={isSpeaking || mood === 'testing' ? '#ff7eb6' : '#38bdf8'}
              opacity="0.88"
            />
            {/* 右猫耳 */}
            <path
              d="M128 54 L134 24 L106 44 Z"
              fill="#ffffff"
              stroke="#64748b"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M125 48 L129 31 L113 43 Z"
              fill={isSpeaking || mood === 'testing' ? '#38bdf8' : '#ff7eb6'}
              opacity="0.88"
            />
            {/* 左右耳罩 */}
            <rect x="37" y="76" width="13" height="28" rx="6.5" fill="#ffffff" stroke="#38bdf8" strokeWidth="1.8" />
            <rect x="130" y="76" width="13" height="28" rx="6.5" fill="#ffffff" stroke="#ff7eb6" strokeWidth="1.8" />
            {/* 说话时耳机音波脉冲 */}
            {isSpeaking && (
              <g stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" opacity="0.85">
                <line x1="30" y1="84" x2="30" y2="96" className="l2d-eq-1" />
                <line x1="25" y1="87" x2="25" y2="93" className="l2d-eq-2" />
                <line x1="150" y1="84" x2="150" y2="96" className="l2d-eq-1" />
                <line x1="155" y1="87" x2="155" y2="93" className="l2d-eq-2" />
              </g>
            )}
          </g>

          {/* 脸庞轮廓 */}
          <path
            d="M52 78 C52 50 128 50 128 78 C128 106 113 125 90 127 C67 125 52 106 52 78 Z"
            fill="url(#l2dSkin)"
            stroke="#e2b5aa"
            strokeWidth="1.3"
          />

          {/* 绯红腮红 */}
          <ellipse
            cx="65"
            cy="102"
            rx="8.5"
            ry="4.2"
            fill="#ff7eb6"
            opacity={showBlush ? 0.45 : 0.22}
          />
          <ellipse
            cx="115"
            cy="102"
            rx="8.5"
            ry="4.2"
            fill="#ff7eb6"
            opacity={showBlush ? 0.45 : 0.22}
          />

          {/* 双眼（支持视线跟随 + 眨眼 + 情绪切换） */}
          <g>
            {blink ? (
              <>
                <path d="M62 91 Q71 96 80 91" fill="none" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M100 91 Q109 96 118 91" fill="none" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
              </>
            ) : happyEyes ? (
              <>
                <path d="M62 92 Q71 83 80 92" fill="none" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M100 92 Q109 83 118 92" fill="none" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
              </>
            ) : (
              <>
                {/* 左眼白 + 虹膜 */}
                <ellipse cx="71" cy="91" rx="9.5" ry="10.5" fill="#ffffff" />
                <g transform={`translate(${eyeX}, ${eyeY})`}>
                  <ellipse cx="71" cy="91.5" rx="7.2" ry="8.4" fill="url(#l2dEye)" />
                  <circle cx="71" cy="92.5" r="3.4" fill="#0f172a" />
                  <circle cx="67.5" cy="87.5" r="2.3" fill="#ffffff" />
                  <circle cx="74" cy="95.5" r="1.2" fill="#ffffff" />
                  {mood === 'excited' && (
                    <text x="67.5" y="95" fontSize="7" fill="#fef08a">
                      ✦
                    </text>
                  )}
                </g>
                <path d="M60 85 Q71 78 82 85" fill="none" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />

                {/* 右眼白 + 虹膜 */}
                <ellipse cx="109" cy="91" rx="9.5" ry="10.5" fill="#ffffff" />
                <g transform={`translate(${eyeX}, ${eyeY})`}>
                  <ellipse cx="109" cy="91.5" rx="7.2" ry="8.4" fill="url(#l2dEye)" />
                  <circle cx="109" cy="92.5" r="3.4" fill="#0f172a" />
                  <circle cx="105.5" cy="87.5" r="2.3" fill="#ffffff" />
                  <circle cx="112" cy="95.5" r="1.2" fill="#ffffff" />
                  {mood === 'excited' && (
                    <text x="105.5" y="95" fontSize="7" fill="#fef08a">
                      ✦
                    </text>
                  )}
                </g>
                <path d="M98 85 Q109 78 120 85" fill="none" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />
              </>
            )}
          </g>

          {/* 唇形（语音播报唇动同步 + 情绪嘴型） */}
          <g>
            {mouthOpen > 0.12 ? (
              <ellipse
                cx="90"
                cy="112"
                rx={4.5 + mouthOpen * 2.2}
                ry={2 + mouthOpen * 4.5}
                fill="#fb7185"
                stroke="#9f1239"
                strokeWidth="1.2"
              />
            ) : mood === 'alert' ? (
              <circle cx="90" cy="112" r="3.2" fill="#fb7185" opacity="0.85" />
            ) : mood === 'excited' ? (
              <path
                d="M83 109 Q90 118 97 109 Z"
                fill="#fb7185"
                stroke="#be123c"
                strokeWidth="1.1"
              />
            ) : (
              <path
                d="M84 110 Q90 115 96 110"
                fill="none"
                stroke="#b45369"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
          </g>

          {/* 前层刘海与头顶摸头交互热区 */}
          <g className="clickable-part" onClick={(e) => triggerZone('head', e)}>
            <path
              d="M48 80 C46 42 134 42 132 80 C126 66 117 62 111 76 C105 63 97 62 92 78 C87 62 77 62 72 77 C65 62 56 66 48 80 Z"
              fill="url(#l2dHair)"
              stroke="#9f85e8"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* 呆毛 */}
            <path
              d="M90 45 C86 30 98 22 104 30 C96 29 93 36 93 45"
              fill="none"
              stroke="#c4b5fd"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {/* 左侧星形发卡 */}
            <path
              d="M111 63 L113.5 68 L119 68.5 L114.8 72 L116 77.5 L111 74.5 L106 77.5 L107.2 72 L103 68.5 L108.5 68 Z"
              fill="#38bdf8"
              stroke="#ffffff"
              strokeWidth="1.2"
            />
          </g>

          {/* 警告态小汗滴 */}
          {mood === 'alert' && (
            <path
              d="M123 73 C126 78 126 83 123 83 C120 83 120 78 123 73 Z"
              fill="#38bdf8"
              opacity="0.9"
            />
          )}
        </g>
      </svg>

      {/* 触摸互动粒子特效 */}
      {sparks.map((s) => (
        <span key={s.id} className="touch-spark" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
          {s.symbol}
        </span>
      ))}
    </div>
  );
};
