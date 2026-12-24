import React, { useState } from 'react';
import { MessageCircle, Sparkles, UserSquare2, Volume2, VolumeX, X } from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import { toAnimeJapaneseLine } from '../services/voiceEngine';
import type { MascotMood } from '../types/mihomo';
import { AnimeLive2DStage } from './AnimeLive2DStage';

const MOOD_BADGE: Record<MascotMood, { label: string; emoji: string; color: string }> = {
  happy: { label: '心情晴朗', emoji: '✨', color: '#38bdf8' },
  excited: { label: '星光满格', emoji: '🌟', color: '#ff7eb6' },
  calm: { label: '结界安定', emoji: '🌸', color: '#a78bfa' },
  alert: { label: '注意波动', emoji: '💫', color: '#fb7185' },
  sleepy: { label: '待机休眠', emoji: '🌙', color: '#94a3b8' },
  testing: { label: '脉冲测速', emoji: '⚡', color: '#facc15' },
};

// 二次元 Live2D 浮动伴侣（支持视线追踪、眨眼、语音唇动同步、摸头彩蛋与 2.5D 原画切换）
export const MascotCompanion: React.FC = () => {
  const { settings, mascot, isSpeaking, touchMascot, updateSettings, speakMascot } = useMihomo();
  // 手机端初始默认收起气泡防止遮挡首屏，点击看板娘随时展开互动
  const [bubbleOpen, setBubbleOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 768 : true
  );

  if (!settings.showMascot) return null;

  const avatarSrc = settings.customAvatar || './assets/kira-mascot.jpg';
  const moodInfo = MOOD_BADGE[mascot.mood] || MOOD_BADGE.happy;
  const jaLine = settings.voiceLang === 'ja' ? toAnimeJapaneseLine(mascot.message) : null;

  const handleTouch = (zone: 'head' | 'ear' | 'body') => {
    setBubbleOpen(true);
    touchMascot(zone);
  };

  const toggleVoice = () => {
    const next = !settings.voiceEnabled;
    updateSettings({ voiceEnabled: next });
    if (next) {
      speakMascot('语音播报已开启！指挥官，听得见我的声音吗？✨', 'excited', true);
    }
  };

  const toggleMascotMode = () => {
    const next = settings.mascotMode === 'live2d' ? 'portrait' : 'live2d';
    updateSettings({ mascotMode: next });
    setBubbleOpen(true);
    speakMascot(
      next === 'live2d'
        ? '已切换为 Live2D 互动形态，试试摸我的头和猫耳耳机吧~ ✨'
        : '已切换为 2.5D 视差立绘形态，移动鼠标看看立体光影效果~ 🌸',
      'happy',
      true
    );
  };

  return (
    <div
      className={`mascot-dock mode-${settings.mascotMode}`}
      role="complementary"
      aria-label="二次元 Live2D 看板娘"
    >
      {bubbleOpen && (
        <div key={mascot.pulseCount} className={`mascot-bubble glass-card ${isSpeaking ? 'speaking' : ''}`}>
          <div className="mascot-bubble-header">
            <span className="mascot-name-pill">
              <Sparkles size={12} />
              {settings.mascotName}
            </span>
            <span
              className="mascot-mood-pill"
              style={{ borderColor: moodInfo.color, color: moodInfo.color }}
            >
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
          {jaLine && <p className="mascot-bubble-ja">{jaLine}</p>}
        </div>
      )}

      <div className="mascot-avatar-wrap">
        <AnimeLive2DStage
          mode={settings.mascotMode}
          mood={mascot.mood}
          isSpeaking={isSpeaking}
          avatarSrc={avatarSrc}
          mascotName={settings.mascotName}
          onTouchZone={handleTouch}
        />

        <div className="mascot-mini-actions">
          <button
            type="button"
            className={`mascot-mini-btn ${settings.voiceEnabled ? 'active' : ''}`}
            onClick={toggleVoice}
            title={settings.voiceEnabled ? '关闭语音播报' : '开启语音播报'}
          >
            {settings.voiceEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
          </button>
          <button
            type="button"
            className="mascot-mini-btn"
            onClick={toggleMascotMode}
            title={
              settings.mascotMode === 'live2d'
                ? '切换至 2.5D 原画立绘'
                : '切换至 Live2D 动态互动模型'
            }
          >
            <UserSquare2 size={12} />
          </button>
          <button
            type="button"
            className="mascot-mini-btn"
            onClick={() => setBubbleOpen((v) => !v)}
            title={bubbleOpen ? '收起气泡' : '展开气泡'}
          >
            <MessageCircle size={12} />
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
