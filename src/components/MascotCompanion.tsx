import React, { useState } from 'react';
import { Sparkles, Volume2, X } from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { MascotMood } from '../types/mihomo';

const MOOD_BADGE: Record<MascotMood, { label: string; emoji: string; color: string }> = {
  happy: { label: '心情晴朗', emoji: '✨', color: '#38bdf8' },
  excited: { label: '星光满格', emoji: '🌟', color: '#ff7eb6' },
  calm: { label: '结界安定', emoji: '🌸', color: '#a78bfa' },
  alert: { label: '注意波动', emoji: '💫', color: '#fb7185' },
  sleepy: { label: '待机休眠', emoji: '🌙', color: '#94a3b8' },
  testing: { label: '脉冲测速', emoji: '⚡', color: '#facc15' },
};

// 二次元看板娘浮动伴侣（带情绪状态、气泡台词与点击彩蛋）
export const MascotCompanion: React.FC = () => {
  const { settings, mascot, pokeMascot, updateSettings } = useMihomo();
  // 手机端初始默认收起气泡防止遮挡首屏，点击看板娘头像随时展开互动
  const [bubbleOpen, setBubbleOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 768 : true
  );
  const [sparkleBurst, setSparkleBurst] = useState(false);

  if (!settings.showMascot) return null;

  const avatarSrc = settings.customAvatar || './assets/kira-mascot.jpg';
  const moodInfo = MOOD_BADGE[mascot.mood] || MOOD_BADGE.happy;

  const handlePoke = () => {
    setBubbleOpen(true);
    pokeMascot();
    setSparkleBurst(true);
    window.setTimeout(() => setSparkleBurst(false), 620);
  };

  return (
    <div className="mascot-dock" role="complementary" aria-label="二次元看板娘">
      {bubbleOpen && (
        <div key={mascot.pulseCount} className="mascot-bubble glass-card">
          <div className="mascot-bubble-header">
            <span className="mascot-name-pill">
              <Sparkles size={12} />
              {settings.mascotName}
            </span>
            <span className="mascot-mood-pill" style={{ borderColor: moodInfo.color, color: moodInfo.color }}>
              {moodInfo.emoji} {moodInfo.label}
            </span>
            <button
              type="button"
              className="mascot-close-btn"
              onClick={() => setBubbleOpen(false)}
              title="收起对话气泡"
            >
              <X size={13} />
            </button>
          </div>
          <p className="mascot-bubble-text">{mascot.message}</p>
        </div>
      )}

      <div className="mascot-avatar-wrap">
        <button
          type="button"
          className={`mascot-avatar-btn ${sparkleBurst ? 'burst' : ''}`}
          onClick={handlePoke}
          title="戳一戳看板娘互动~"
        >
          <span className="mascot-ring" />
          <img src={avatarSrc} alt={settings.mascotName} className="mascot-img" />
          <span className="mascot-status-dot" style={{ backgroundColor: moodInfo.color }} />
        </button>

        <div className="mascot-mini-actions">
          <button
            type="button"
            className="mascot-mini-btn"
            onClick={() => setBubbleOpen((v) => !v)}
            title={bubbleOpen ? '隐藏气泡' : '展开气泡'}
          >
            <Volume2 size={12} />
          </button>
          <button
            type="button"
            className="mascot-mini-btn"
            onClick={() => updateSettings({ showMascot: false })}
            title="隐藏看板娘（可在设置中重新开启）"
          >
            <X size={12} />
          </button>
        </div>
      </div>
    </div>
  );
};
