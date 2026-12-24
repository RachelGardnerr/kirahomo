import React, { useCallback, useState } from 'react';
import { MessageCircle, Sparkles, UserSquare2, Volume2, VolumeX, X } from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import { toAnimeJapaneseLine } from '../services/voiceEngine';
import type { MascotMood } from '../types/mihomo';
import { getCommanderName } from '../utils/format';
import { AnimeLive2DStage } from './AnimeLive2DStage';
import { RealLive2DLoader } from './RealLive2DLoader';

const MOOD_BADGE: Record<MascotMood, { label: string; emoji: string; color: string }> = {
  happy: { label: '心情晴朗', emoji: '✨', color: '#38bdf8' },
  excited: { label: '星光满格', emoji: '🌟', color: '#ff7eb6' },
  calm: { label: '结界安定', emoji: '🌸', color: '#a78bfa' },
  alert: { label: '注意波动', emoji: '💫', color: '#fb7185' },
  sleepy: { label: '待机休眠', emoji: '🌙', color: '#94a3b8' },
  testing: { label: '脉冲测速', emoji: '⚡', color: '#facc15' },
};

// 二次元双擎看板娘伴侣：
// 默认模式 (portrait)：绝美多表情 2.5D 原画立牌（自然眨眼 / 语音口型同步 / 害羞摸头 / 柔顺视差，离线秒开）
// 真 Live2D 模式 (live2d)：加载真实 Cubism WebGL 骨骼动画模型（支持换模型与自定义 .model3.json）
export const MascotCompanion: React.FC = () => {
  const { settings, mascot, isSpeaking, touchMascot, updateSettings, speakMascot, notify } =
    useMihomo();

  const [bubbleOpen, setBubbleOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 768 : true
  );

  const handleLive2DFallback = useCallback(
    (reason: string) => {
      notify(`${reason}，已自动切换回 Kira 多表情精绘立绘`, 'warning');
      updateSettings({ mascotMode: 'portrait' });
    },
    [notify, updateSettings]
  );

  if (!settings.showMascot) return null;

  const commanderName = getCommanderName(settings.commanderName);
  const moodInfo = MOOD_BADGE[mascot.mood] || MOOD_BADGE.happy;
  const jaLine =
    settings.voiceLang === 'ja' ? toAnimeJapaneseLine(mascot.message, commanderName) : null;

  const handleTouch = (zone: 'head' | 'ear' | 'body') => {
    setBubbleOpen(true);
    touchMascot(zone);
  };

  const toggleVoice = () => {
    const next = !settings.voiceEnabled;
    updateSettings({ voiceEnabled: next });
    if (next) {
      speakMascot(`语音播报已开启！${commanderName}，听得见我的声音吗？✨`, 'excited', true);
    }
  };

  const toggleMascotMode = () => {
    const next = settings.mascotMode === 'portrait' ? 'live2d' : 'portrait';
    updateSettings({ mascotMode: next });
    setBubbleOpen(true);
    speakMascot(
      next === 'live2d'
        ? '正在召唤真实 Live2D (Cubism WebGL) 骨骼看板娘，请稍等片刻哦~ ✨'
        : '已切回 Kira 多表情精绘 2.5D 立牌，试试摸摸头和戳戳猫耳吧~ 💗',
      'happy',
      true
    );
  };

  return (
    <>
      {settings.mascotMode === 'live2d' && (
        <RealLive2DLoader
          modelUrl={settings.live2dModelUrl}
          onFallback={handleLive2DFallback}
        />
      )}

      <div
        className={`mascot-dock mode-${settings.mascotMode}`}
        role="complementary"
        aria-label="二次元看板娘"
      >
        {bubbleOpen && (
          <div
            key={mascot.pulseCount}
            className={`mascot-bubble glass-card ${isSpeaking ? 'speaking' : ''}`}
          >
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
          {settings.mascotMode === 'portrait' && (
            <AnimeLive2DStage
              mood={mascot.mood}
              isSpeaking={isSpeaking}
              customAvatar={settings.customAvatar}
              mascotName={settings.mascotName}
              pulseCount={mascot.pulseCount}
              onTouchZone={handleTouch}
            />
          )}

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
              className={`mascot-mini-btn ${settings.mascotMode === 'live2d' ? 'active' : ''}`}
              onClick={toggleMascotMode}
              title={
                settings.mascotMode === 'portrait'
                  ? '切换至真 Live2D 骨骼模型 (Cubism WebGL)'
                  : '切回 Kira 多表情 2.5D 精绘立牌'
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
    </>
  );
};
