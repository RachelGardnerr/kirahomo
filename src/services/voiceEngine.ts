import type { CustomVoiceSlot, VoiceLang } from '../types/mihomo';
import { getCustomAudioUrl } from './customAudioStore';

// 二次元看板娘多引擎语音播报系统：
// 1. 优先支持用户自定义声音文件（本地 IndexedDB 音频或在线音频直链，按场景或默认通用匹配）
// 2. 日语萌音内置离线神经日语语音包（ja-JP-NanamiNeural），彻底解决国产手机/WebView 缺少日语 TTS 无声问题
// 3. 修复 Web Speech API voiceschanged 异步加载与 Android cancel/speak 竞态，支持 Android 原生 TTS 桥接与云端/音效兜底

declare global {
  interface Window {
    KiraNativeTTS?: {
      speak?: (text: string, lang: string, pitch: number, rate: number) => boolean;
      stop?: () => void;
      isAvailable?: () => boolean;
    };
  }
}

export type JapaneseClipKey =
  | 'switch'
  | 'testing'
  | 'test_done'
  | 'mode'
  | 'theme'
  | 'clean'
  | 'sub'
  | 'restart'
  | 'head'
  | 'ear'
  | 'error'
  | 'greeting';

export type VoicePlaybackSource =
  | 'custom'
  | 'bundled-ja'
  | 'native-android'
  | 'web-speech'
  | 'online-tts'
  | 'chime'
  | 'none';

export interface VoiceOptions {
  enabled: boolean;
  lang: VoiceLang;
  pitch: number;
  rate: number;
  volume: number;
  customVoiceEnabled?: boolean;
  customVoiceUrls?: Partial<Record<CustomVoiceSlot, string>>;
  onStart?: () => void;
  onEnd?: () => void;
  onSource?: (source: VoicePlaybackSource) => void;
}

export interface VoiceDiagnostics {
  speechSupported: boolean;
  zhVoicesCount: number;
  jaVoicesCount: number;
  nativeBridgeAvailable: boolean;
  bundledJaAvailable: boolean;
}

export const CUSTOM_VOICE_SLOTS: Array<{
  id: CustomVoiceSlot;
  label: string;
  desc: string;
}> = [
  { id: 'default', label: '🎵 默认通用 / 试听语音', desc: '未单独配置场景时自动播放此声音' },
  { id: 'switch', label: '🚀 切换代理节点', desc: '选择或切换策略组节点时触发' },
  { id: 'test', label: '⚡ 延迟测速', desc: '发起测速脉冲或测速完成时触发' },
  { id: 'mode', label: '🌸 切换代理模式', desc: '切换规则 / 全局 / 直连模式时触发' },
  { id: 'sub', label: '☁️ 更新订阅与规则', desc: '同步机场订阅或规则集合时触发' },
  { id: 'poke', label: '💗 看板娘互动', desc: '摸头、戳猫耳或点击看板娘时触发' },
  { id: 'clean', label: '✨ 维护 / 换肤 / 重启', desc: '清缓存、重载配置、重启或换主题时触发' },
  { id: 'error', label: '⚠️ 异常与失败提醒', desc: '连接后端失败或操作异常时触发' },
];

const JA_CLIP_LINES: Record<JapaneseClipKey, string> = {
  switch: 'ノード切り替え完了！スターライト・ワープ発進だよっ！',
  testing: 'スターライト・パルス発射！レイテンシを測定中だよ、ちょっと待ってね！',
  test_done: 'スピードテスト完了！めっちゃ速いね、司令官！',
  mode: 'プロキシ結界、モードチェンジ完了！任せてね、司令官！',
  theme: 'テーマチェンジ完了！気分も新しくなるね！',
  clean: 'キャッシュ浄化完了！空気がとってもスッキリしたね！',
  sub: 'サブスクリプションの同期が完了したよ！最新のノードを受信済み！',
  restart: 'コア再起動完了！エネルギー百パーセント、いつでも出撃できるよ！',
  head: 'えへへ、撫でてくれてありがとう、司令官！',
  ear: 'きゃっ、猫耳ヘッドホンはくすぐったいよぉ！',
  error: 'あれれ？接続に少し問題があるみたい。設定を確認してみてね！',
  greeting: 'キラ、いつでも待機中だよ！今日も一緒にネットの星海を旅しようね！',
};

// 清洗掉颜文字与 Emoji，避免 TTS 朗读奇怪符号
function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\([^)]*[ω∀•̀ㅂ´▽⁄][^)]*\)/g, '')
    .replace(/[✨🌸⚡🌟💎🛡️🎧🗺️✦♪]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyVoiceEvent(zhText: string): {
  clipKey: JapaneseClipKey;
  slot: CustomVoiceSlot;
  jaLine: string;
} {
  let clipKey: JapaneseClipKey = 'greeting';
  let slot: CustomVoiceSlot = 'default';

  if (zhText.includes('切换至') || zhText.includes('星轨已切换') || zhText.includes('已连接到')) {
    clipKey = 'switch';
    slot = 'switch';
  } else if (zhText.includes('测速脉冲') || zhText.includes('正在为订阅') || zhText.includes('健康检查')) {
    clipKey = 'testing';
    slot = 'test';
  } else if (zhText.includes('光速') || zhText.includes('大功告成') || zhText.includes('测速完成') || zhText.includes('延迟已刷新') || zhText.includes('体检完毕')) {
    clipKey = 'test_done';
    slot = 'test';
  } else if (zhText.includes('结界切换为') || zhText.includes('规则分流') || zhText.includes('全局')) {
    clipKey = 'mode';
    slot = 'mode';
  } else if (zhText.includes('世界线') || zhText.includes('次元皮肤') || zhText.includes('字体') || zhText.includes('壁纸') || zhText.includes('头像')) {
    clipKey = 'theme';
    slot = 'clean';
  } else if (zhText.includes('净化') || zhText.includes('断开') || zhText.includes('清空') || zhText.includes('重载') || zhText.includes('擦拭')) {
    clipKey = 'clean';
    slot = 'clean';
  } else if (zhText.includes('订阅') || zhText.includes('星图') || zhText.includes('规则结界') || zhText.includes('GEO')) {
    clipKey = 'sub';
    slot = 'sub';
  } else if (zhText.includes('重启') || zhText.includes('升级') || zhText.includes('新版本') || zhText.includes('拉取完成')) {
    clipKey = 'restart';
    slot = 'clean';
  } else if (zhText.includes('摸头') || zhText.includes('头发') || zhText.includes('呆毛')) {
    clipKey = 'head';
    slot = 'poke';
  } else if (zhText.includes('耳朵') || zhText.includes('耳机') || zhText.includes('猫耳')) {
    clipKey = 'ear';
    slot = 'poke';
  } else if (zhText.includes('失败') || zhText.includes('阻力') || zhText.includes('问题')) {
    clipKey = 'error';
    slot = 'error';
  } else if (zhText.includes('别戳啦')) {
    clipKey = 'head';
    slot = 'poke';
  }

  return {
    clipKey,
    slot,
    jaLine: JA_CLIP_LINES[clipKey],
  };
}

// 根据事件中文文案智能生成地道二次元日语语音台词
export function toAnimeJapaneseLine(zhText: string, commanderName?: string): string {
  const line = classifyVoiceEvent(zhText).jaLine;
  const custom = (commanderName || '').trim();
  if (custom && custom !== '指挥官') {
    return line.replace(/司令官/g, custom);
  }
  return line;
}

function pickBestVoice(voices: SpeechSynthesisVoice[], lang: VoiceLang): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  if (lang === 'ja') {
    const jaVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('ja'));
    const preferredJa = [
      /nanami/i,
      /haruka/i,
      /ayumi/i,
      /kyoko/i,
      /o-ren/i,
      /google 日本語/i,
      /female/i,
    ];
    for (const pattern of preferredJa) {
      const found = jaVoices.find((v) => pattern.test(v.name));
      if (found) return found;
    }
    return jaVoices[0] || null;
  }

  const zhVoices = voices.filter((v) => /^zh/i.test(v.lang));
  const preferredZh = [
    /xiaoxiao/i,
    /xiaoyi/i,
    /xiaochen/i,
    /xiaohan/i,
    /tingting/i,
    /meijia/i,
    /yaoyao/i,
    /huihui/i,
    /google 普通话/i,
    /female/i,
  ];
  for (const pattern of preferredZh) {
    const found = zhVoices.find((v) => pattern.test(v.name));
    if (found) return found;
  }
  return zhVoices[0] || null;
}

class AnimeVoiceEngine {
  private speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  private cachedVoices: SpeechSynthesisVoice[] = [];
  private currentAudio: HTMLAudioElement | null = null;
  private currentBufferSource: AudioBufferSourceNode | null = null;
  private sharedAudioCtx: AudioContext | null = null;
  private playbackSeq = 0;
  private endSafetyTimer: number | null = null;
  private speechDelayTimer: number | null = null;
  private parentBridgeAvailable = false;
  private parentPinged = false;
  private pendingParentRequests = new Map<string, (ok: boolean) => void>();

  constructor() {
    if (this.speechSupported) {
      this.refreshVoices();
      try {
        window.speechSynthesis.addEventListener?.('voiceschanged', () => {
          this.refreshVoices();
        });
      } catch {
        // ignore
      }
    }

    if (typeof window !== 'undefined') {
      // Unlock shared AudioContext on first user interaction so async fallbacks never stay suspended
      const unlockAudio = () => {
        const ctx = this.ensureAudioContext();
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      };
      window.addEventListener('pointerdown', unlockAudio, { passive: true });
      window.addEventListener('touchstart', unlockAudio, { passive: true });
      window.addEventListener('keydown', unlockAudio, { passive: true });

      // Cross-origin iframe bridge for KiraBox Android WebView parent TTS host
      if (window.parent && window.parent !== window) {
        window.addEventListener('message', (evt: MessageEvent) => {
          const data = evt.data as
            | { type?: string; available?: boolean; host?: string; requestId?: string; ok?: boolean }
            | null
            | undefined;
          if (!data || typeof data !== 'object') return;
          if (data.type === 'kira-tts-pong') {
            this.parentBridgeAvailable = Boolean(data.available);
            if (data.host === 'kirabox') {
              (window as unknown as { __kiraEmbeddedHost?: string }).__kiraEmbeddedHost = 'kirabox';
            }
          } else if (data.type === 'kira-tts-result' && typeof data.requestId === 'string') {
            const resolver = this.pendingParentRequests.get(data.requestId);
            if (resolver) {
              this.pendingParentRequests.delete(data.requestId);
              resolver(Boolean(data.ok));
            }
          }
        });
        this.pingParentBridge();
      }
    }
  }

  private pingParentBridge(): void {
    if (typeof window === 'undefined' || !window.parent || window.parent === window) return;
    this.parentPinged = true;
    try {
      window.parent.postMessage({ type: 'kira-tts-ping' }, '*');
    } catch {
      // ignore
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (this.sharedAudioCtx && this.sharedAudioCtx.state !== 'closed') {
        return this.sharedAudioCtx;
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.sharedAudioCtx = new AudioCtx();
      return this.sharedAudioCtx;
    } catch {
      return null;
    }
  }

  private isAndroidWebView(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return /Android/i.test(ua) && (/;\s*wv\)/i.test(ua) || /Version\/\d+\.\d+/i.test(ua));
  }

  private hasDirectNativeTts(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      if (typeof window.KiraNativeTTS?.speak !== 'function') return false;
      if (typeof window.KiraNativeTTS?.isAvailable === 'function') {
        return Boolean(window.KiraNativeTTS.isAvailable());
      }
      return true;
    } catch {
      return false;
    }
  }

  private refreshVoices(): SpeechSynthesisVoice[] {
    if (!this.speechSupported) return [];
    try {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) {
        this.cachedVoices = list;
      }
    } catch {
      // ignore
    }
    return this.cachedVoices;
  }

  public isSupported(): boolean {
    // 内置离线音频与自定义音频支持全部现代浏览器与 Android WebView
    return typeof window !== 'undefined' && (typeof Audio !== 'undefined' || this.speechSupported);
  }

  public getDiagnostics(): VoiceDiagnostics {
    const voices = this.refreshVoices();
    if (!this.parentPinged) {
      this.pingParentBridge();
    }
    return {
      speechSupported: this.speechSupported,
      zhVoicesCount: voices.filter((v) => /^zh/i.test(v.lang)).length,
      jaVoicesCount: voices.filter((v) => v.lang.toLowerCase().startsWith('ja')).length,
      nativeBridgeAvailable: this.hasDirectNativeTts() || this.parentBridgeAvailable,
      bundledJaAvailable: typeof Audio !== 'undefined',
    };
  }

  public stop(): void {
    this.playbackSeq += 1;
    if (this.endSafetyTimer !== null) {
      window.clearTimeout(this.endSafetyTimer);
      this.endSafetyTimer = null;
    }
    if (this.speechDelayTimer !== null) {
      window.clearTimeout(this.speechDelayTimer);
      this.speechDelayTimer = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
        this.currentAudio.onended = null;
        this.currentAudio.onerror = null;
        this.currentAudio.src = '';
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    if (this.currentBufferSource) {
      try {
        this.currentBufferSource.onended = null;
        this.currentBufferSource.stop();
        this.currentBufferSource.disconnect();
      } catch {
        // ignore
      }
      this.currentBufferSource = null;
    }
    if (this.speechSupported) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore
      }
    }
    try {
      window.KiraNativeTTS?.stop?.();
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ type: 'kira-tts-stop' }, '*');
      } catch {
        // ignore
      }
    }
  }

  // WebAudio decodeAudioData 兜底：彻底绕过 Android WebView / 跨源 iframe 中 <audio> 标签 Range 失败限制
  private async playAudioViaWebAudio(
    url: string,
    volume: number,
    rate: number,
    seq: number,
    onStart?: () => void,
    onEnd?: () => void
  ): Promise<boolean> {
    if (typeof fetch === 'undefined' || !url || seq !== this.playbackSeq) return false;
    // 仅对同源/相对路径或 blob/data URL 使用 fetch+decodeAudioData，避免外部 TTS 跨域报错
    const isExternal = /^https?:\/\//i.test(url) && typeof window !== 'undefined' && !url.startsWith(window.location.origin);
    if (isExternal) return false;

    const ctx = this.ensureAudioContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const resp = await fetch(url);
      if (!resp.ok || seq !== this.playbackSeq) return false;
      const arrBuf = await resp.arrayBuffer();
      if (seq !== this.playbackSeq) return false;
      const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
      if (seq !== this.playbackSeq) return false;

      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = decoded;
      source.playbackRate.value = Math.max(0.75, Math.min(1.45, rate));
      gain.gain.value = Math.max(0, Math.min(1, volume));
      source.connect(gain);
      gain.connect(ctx.destination);

      this.currentBufferSource = source;
      source.onended = () => {
        if (this.currentBufferSource === source) {
          this.currentBufferSource = null;
        }
        if (seq === this.playbackSeq) {
          onEnd?.();
        }
      };

      onStart?.();
      source.start(0);
      return true;
    } catch {
      return false;
    }
  }

  // 通过 HTML5 Audio 播放本地打包音频、IndexedDB 自定义音频或在线音频（失败时自动切换 WebAudio 播放）
  private async playAudioUrl(
    url: string,
    volume: number,
    rate: number,
    seq: number,
    onStart?: () => void,
    onEnd?: () => void
  ): Promise<boolean> {
    if (!url || seq !== this.playbackSeq) return false;

    const htmlOk =
      typeof Audio !== 'undefined'
        ? await new Promise<boolean>((resolve) => {
            if (seq !== this.playbackSeq) {
              resolve(false);
              return;
            }

            const audio = new Audio();
            audio.preload = 'auto';
            audio.volume = Math.max(0, Math.min(1, volume));
            // 支持调节语速，同时限制在自然可听区间
            const clampedRate = Math.max(0.75, Math.min(1.45, rate));
            audio.playbackRate = clampedRate;
            const audioWithPitch = audio as HTMLAudioElement & {
              preservesPitch?: boolean;
              webkitPreservesPitch?: boolean;
            };
            if ('preservesPitch' in audioWithPitch) audioWithPitch.preservesPitch = true;
            if ('webkitPreservesPitch' in audioWithPitch) audioWithPitch.webkitPreservesPitch = true;

            let settled = false;
            let started = false;

            const finish = (ok: boolean) => {
              if (!settled) {
                settled = true;
                resolve(ok);
              }
            };

            const cleanupEnd = () => {
              if (this.endSafetyTimer !== null) {
                window.clearTimeout(this.endSafetyTimer);
                this.endSafetyTimer = null;
              }
              if (this.currentAudio === audio) {
                this.currentAudio = null;
              }
              if (started && seq === this.playbackSeq) {
                onEnd?.();
              }
            };

            const loadTimeout = window.setTimeout(() => {
              if (!started) {
                try {
                  audio.pause();
                  audio.src = '';
                } catch {
                  // ignore
                }
                if (this.currentAudio === audio) this.currentAudio = null;
                finish(false);
              }
            }, 2600);

            audio.onplaying = () => {
              if (seq !== this.playbackSeq) {
                audio.pause();
                finish(false);
                return;
              }
              window.clearTimeout(loadTimeout);
              started = true;
              onStart?.();
              finish(true);
              // 兜底防卡死：音频最长 45 秒后确保复位说话状态
              this.endSafetyTimer = window.setTimeout(() => {
                cleanupEnd();
              }, 45_000);
            };

            audio.onended = () => {
              window.clearTimeout(loadTimeout);
              cleanupEnd();
            };

            audio.onerror = () => {
              window.clearTimeout(loadTimeout);
              if (started) {
                cleanupEnd();
              } else {
                if (this.currentAudio === audio) this.currentAudio = null;
                finish(false);
              }
            };

            this.currentAudio = audio;
            audio.src = url;
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(() => {
                window.clearTimeout(loadTimeout);
                if (this.currentAudio === audio) this.currentAudio = null;
                finish(false);
              });
            }
          })
        : false;

    if (htmlOk) return true;
    if (seq !== this.playbackSeq) return false;
    return this.playAudioViaWebAudio(url, volume, rate, seq, onStart, onEnd);
  }

  // 使用 Web Speech API 播报（带真实启动看门狗：若系统缺少对应语种语音包静默失败，自动返回 false 触发兜底）
  private playWebSpeech(
    text: string,
    lang: VoiceLang,
    pitch: number,
    rate: number,
    volume: number,
    seq: number,
    requireMatchingVoice: boolean,
    onStart?: () => void,
    onEnd?: () => void
  ): Promise<boolean> {
    if (!this.speechSupported || !text) return Promise.resolve(false);

    const voices = this.refreshVoices();
    const matchedVoice = pickBestVoice(voices, lang);
    // 关键修复：若系统明确没有日语语音包，不盲目调用无声的 ja-JP Web Speech
    if (requireMatchingVoice && !matchedVoice) {
      return Promise.resolve(false);
    }
    // Android WebView 的 speechSynthesis 往往只有空壳（getVoices() 为空且静默吞掉），快速跳过避免白等 1.2s
    if (this.isAndroidWebView() && voices.length === 0) {
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      if (seq !== this.playbackSeq) {
        resolve(false);
        return;
      }

      try {
        const wasBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
        if (wasBusy) {
          window.speechSynthesis.cancel();
        }
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }

        const startSpeech = () => {
          if (seq !== this.playbackSeq) {
            resolve(false);
            return;
          }
          const utterance = new SpeechSynthesisUtterance(text);
          if (matchedVoice) {
            utterance.voice = matchedVoice;
            utterance.lang = matchedVoice.lang;
          } else {
            utterance.lang = lang === 'ja' ? 'ja-JP' : 'zh-CN';
          }
          utterance.pitch = Math.max(0.5, Math.min(2.0, pitch));
          utterance.rate = Math.max(0.6, Math.min(1.6, rate));
          utterance.volume = Math.max(0, Math.min(1, volume));

          let started = false;
          let settled = false;

          const watchdog = window.setTimeout(() => {
            if (!started && !settled) {
              settled = true;
              try {
                window.speechSynthesis.cancel();
              } catch {
                // ignore
              }
              resolve(false);
            }
          }, 1200);

          utterance.onstart = () => {
            window.clearTimeout(watchdog);
            if (seq !== this.playbackSeq) return;
            started = true;
            if (!settled) {
              settled = true;
              resolve(true);
            }
            onStart?.();
          };

          utterance.onend = () => {
            window.clearTimeout(watchdog);
            if (seq === this.playbackSeq && started) {
              onEnd?.();
            }
            if (!settled) {
              settled = true;
              resolve(started);
            }
          };

          utterance.onerror = () => {
            window.clearTimeout(watchdog);
            if (seq === this.playbackSeq && started) {
              onEnd?.();
            }
            if (!settled) {
              settled = true;
              resolve(false);
            }
          };

          window.speechSynthesis.speak(utterance);
        };

        // 修复 Android Chromium cancel() 后立刻 speak() 被吞掉的问题
        if (wasBusy) {
          this.speechDelayTimer = window.setTimeout(startSpeech, 60);
        } else {
          startSpeech();
        }
      } catch {
        resolve(false);
      }
    });
  }

  // Android APP 壳层原生 TTS 桥接（同时支持直接注入 window.KiraNativeTTS 与 KiraBox 跨源 iframe postMessage 代理）
  private async playNativeAndroidTts(
    text: string,
    lang: VoiceLang,
    pitch: number,
    rate: number,
    seq: number,
    onStart?: () => void,
    onEnd?: () => void
  ): Promise<boolean> {
    if (typeof window === 'undefined' || !text || seq !== this.playbackSeq) {
      return false;
    }

    const langTag = lang === 'ja' ? 'ja-JP' : 'zh-CN';
    const estimatedMs = Math.max(1500, Math.min(7000, text.length * 165));

    // 1. 直接调用当前窗口注入的 window.KiraNativeTTS
    if (typeof window.KiraNativeTTS?.speak === 'function') {
      try {
        const ok = Boolean(window.KiraNativeTTS.speak(text, langTag, pitch, rate));
        if (ok) {
          onStart?.();
          this.endSafetyTimer = window.setTimeout(() => {
            if (seq === this.playbackSeq) onEnd?.();
          }, estimatedMs);
          return true;
        }
      } catch {
        // fall through to parent postMessage bridge
      }
    }

    // 2. 通过 postMessage 委托宿主窗口（如 KiraBox 内的跨源 WebUI iframe）调用原生 Android TTS
    if (window.parent && window.parent !== window) {
      const requestId = `tts-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const ok = await new Promise<boolean>((resolve) => {
        const timer = window.setTimeout(() => {
          this.pendingParentRequests.delete(requestId);
          resolve(false);
        }, 700);
        this.pendingParentRequests.set(requestId, (result) => {
          window.clearTimeout(timer);
          resolve(result);
        });
        try {
          window.parent.postMessage(
            {
              type: 'kira-tts-speak',
              requestId,
              text,
              lang: langTag,
              pitch,
              rate,
            },
            '*'
          );
        } catch {
          window.clearTimeout(timer);
          this.pendingParentRequests.delete(requestId);
          resolve(false);
        }
      });

      if (ok && seq === this.playbackSeq) {
        this.parentBridgeAvailable = true;
        onStart?.();
        this.endSafetyTimer = window.setTimeout(() => {
          if (seq === this.playbackSeq) onEnd?.();
        }, estimatedMs);
        return true;
      }
    }

    return false;
  }

  // 离线最终兜底：轻柔的二次元风星光提示和弦（复用已解锁 AudioContext，避免异步延迟后 suspended 静音）
  private async playAnimeChime(volume: number, onStart?: () => void, onEnd?: () => void): Promise<boolean> {
    try {
      const ctx = this.ensureAudioContext();
      if (!ctx) return false;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const now = ctx.currentTime;
      const notes = [659.25, 880, 1174.66]; // E5 -> A5 -> D6 轻灵星光三音
      const gainLevel = Math.max(0.04, Math.min(0.22, volume * 0.18));

      onStart?.();
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.085);
        gain.gain.setValueAtTime(0.0001, now + i * 0.085);
        gain.gain.exponentialRampToValueAtTime(gainLevel, now + i * 0.085 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.085);
        osc.stop(now + i * 0.085 + 0.26);
      });

      window.setTimeout(() => {
        onEnd?.();
      }, 520);
      return true;
    } catch {
      return false;
    }
  }

  // 解析用户为某个场景配置的自定义音频（优先当前场景，其次默认通用槽位；本地上传优先于直链）
  private async resolveCustomAudioSource(
    slot: CustomVoiceSlot,
    customUrls?: Partial<Record<CustomVoiceSlot, string>>
  ): Promise<string | null> {
    const candidates: CustomVoiceSlot[] = slot === 'default' ? ['default'] : [slot, 'default'];
    for (const s of candidates) {
      const localUrl = await getCustomAudioUrl(s);
      if (localUrl) return localUrl;
      const remoteUrl = customUrls?.[s]?.trim();
      if (remoteUrl) return remoteUrl;
    }
    return null;
  }

  // 在设置页单独试听某个自定义声音槽位
  public async previewCustomSlot(
    slot: CustomVoiceSlot,
    customUrl: string | undefined,
    volume: number,
    rate: number,
    onStart?: () => void,
    onEnd?: () => void
  ): Promise<boolean> {
    this.stop();
    const seq = this.playbackSeq;
    const localUrl = await getCustomAudioUrl(slot);
    const src = localUrl || customUrl?.trim() || '';
    if (!src) return false;
    return this.playAudioUrl(src, volume, rate, seq, onStart, onEnd);
  }

  public speak(zhText: string, opts: VoiceOptions): { spokenText: string; started: boolean } {
    const { clipKey, slot, jaLine } = classifyVoiceEvent(zhText);
    const targetText = opts.lang === 'ja' ? jaLine : sanitizeForSpeech(zhText);

    if (!opts.enabled || !targetText) {
      return { spokenText: targetText, started: false };
    }

    // 趁用户点击手势仍处于激活期，预先唤醒共享 AudioContext
    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    this.stop();
    const seq = this.playbackSeq;

    void (async () => {
      // 1. 优先尝试用户自定义声音文件
      if (opts.customVoiceEnabled) {
        const customSrc = await this.resolveCustomAudioSource(slot, opts.customVoiceUrls);
        if (seq !== this.playbackSeq) return;
        if (customSrc) {
          const ok = await this.playAudioUrl(
            customSrc,
            opts.volume,
            opts.rate,
            seq,
            opts.onStart,
            opts.onEnd
          );
          if (ok) {
            opts.onSource?.('custom');
            return;
          }
        }
      }

      // 2. 日语模式：优先播放内置离线神经日语二次元语音包（彻底解决手机/WebView无日语TTS无声）
      if (opts.lang === 'ja') {
        const bundledUrl = `./assets/voices/ja/${clipKey}.mp3`;
        const okBundled = await this.playAudioUrl(
          bundledUrl,
          opts.volume,
          opts.rate,
          seq,
          opts.onStart,
          opts.onEnd
        );
        if (okBundled) {
          opts.onSource?.('bundled-ja');
          return;
        }
        if (seq !== this.playbackSeq) return;

        // 兜底 A：Android 原生 TTS（支持直接桥接与 KiraBox 宿主 iframe 代理）
        const okNativeJa = await this.playNativeAndroidTts(
          jaLine,
          'ja',
          opts.pitch,
          opts.rate,
          seq,
          opts.onStart,
          opts.onEnd
        );
        if (okNativeJa) {
          opts.onSource?.('native-android');
          return;
        }
        if (seq !== this.playbackSeq) return;

        // 兜底 B：若设备确实装了系统日语语音包，使用 Web Speech API
        const okSpeech = await this.playWebSpeech(
          jaLine,
          'ja',
          opts.pitch,
          opts.rate,
          opts.volume,
          seq,
          true,
          opts.onStart,
          opts.onEnd
        );
        if (okSpeech) {
          opts.onSource?.('web-speech');
          return;
        }
        if (seq !== this.playbackSeq) return;

        // 兜底 C：在线日语 TTS 音频流
        const gttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=ja&q=${encodeURIComponent(jaLine)}`;
        const okOnline = await this.playAudioUrl(
          gttsUrl,
          opts.volume,
          opts.rate,
          seq,
          opts.onStart,
          opts.onEnd
        );
        if (okOnline) {
          opts.onSource?.('online-tts');
          return;
        }
        if (seq !== this.playbackSeq) return;

        if (await this.playAnimeChime(opts.volume, opts.onStart, opts.onEnd)) {
          opts.onSource?.('chime');
          return;
        }
        opts.onSource?.('none');
        opts.onEnd?.();
        return;
      }

      // 3. 中文模式：
      // 在 Android WebView / KiraBox 内置 WebUI 中优先调用系统原生 TextToSpeech（直接或通过宿主 iframe postMessage），
      // 彻底避开 Android WebView speechSynthesis 空壳静音问题；在桌面/手机浏览器中优先使用 Web Speech 软萌女声。
      const preferNativeFirst =
        this.hasDirectNativeTts() ||
        this.parentBridgeAvailable ||
        this.isAndroidWebView();

      if (preferNativeFirst) {
        const okNativeFirst = await this.playNativeAndroidTts(
          targetText,
          'zh',
          opts.pitch,
          opts.rate,
          seq,
          opts.onStart,
          opts.onEnd
        );
        if (okNativeFirst) {
          opts.onSource?.('native-android');
          return;
        }
        if (seq !== this.playbackSeq) return;
      }

      const okZhSpeech = await this.playWebSpeech(
        targetText,
        'zh',
        opts.pitch,
        opts.rate,
        opts.volume,
        seq,
        false,
        opts.onStart,
        opts.onEnd
      );
      if (okZhSpeech) {
        opts.onSource?.('web-speech');
        return;
      }
      if (seq !== this.playbackSeq) return;

      if (!preferNativeFirst) {
        const okNativeFallback = await this.playNativeAndroidTts(
          targetText,
          'zh',
          opts.pitch,
          opts.rate,
          seq,
          opts.onStart,
          opts.onEnd
        );
        if (okNativeFallback) {
          opts.onSource?.('native-android');
          return;
        }
        if (seq !== this.playbackSeq) return;
      }

      const gttsZhUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=zh-CN&q=${encodeURIComponent(targetText.slice(0, 120))}`;
      const okOnlineZh = await this.playAudioUrl(
        gttsZhUrl,
        opts.volume,
        opts.rate,
        seq,
        opts.onStart,
        opts.onEnd
      );
      if (okOnlineZh) {
        opts.onSource?.('online-tts');
        return;
      }
      if (seq !== this.playbackSeq) return;

      if (await this.playAnimeChime(opts.volume, opts.onStart, opts.onEnd)) {
        opts.onSource?.('chime');
        return;
      }
      opts.onSource?.('none');
      opts.onEnd?.();
    })();

    return { spokenText: targetText, started: true };
  }
}

export const voiceEngine = new AnimeVoiceEngine();
