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
  private playbackSeq = 0;
  private endSafetyTimer: number | null = null;
  private speechDelayTimer: number | null = null;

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
    return {
      speechSupported: this.speechSupported,
      zhVoicesCount: voices.filter((v) => /^zh/i.test(v.lang)).length,
      jaVoicesCount: voices.filter((v) => v.lang.toLowerCase().startsWith('ja')).length,
      nativeBridgeAvailable: Boolean(
        typeof window !== 'undefined' && typeof window.KiraNativeTTS?.speak === 'function'
      ),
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
  }

  // 通过 HTML5 Audio 播放本地打包音频、IndexedDB 自定义音频或在线音频
  private playAudioUrl(
    url: string,
    volume: number,
    rate: number,
    seq: number,
    onStart?: () => void,
    onEnd?: () => void
  ): Promise<boolean> {
    if (typeof Audio === 'undefined' || !url) return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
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
          finish(false);
        }
      }, 3200);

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
    });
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

  // Android APP 壳层原生 TTS 桥接（若在打包的 Android APK 中运行）
  private playNativeAndroidTts(
    text: string,
    lang: VoiceLang,
    pitch: number,
    rate: number,
    seq: number,
    onStart?: () => void,
    onEnd?: () => void
  ): boolean {
    if (typeof window === 'undefined' || typeof window.KiraNativeTTS?.speak !== 'function') {
      return false;
    }
    try {
      const ok = window.KiraNativeTTS.speak(
        text,
        lang === 'ja' ? 'ja-JP' : 'zh-CN',
        pitch,
        rate
      );
      if (ok) {
        onStart?.();
        const estimatedMs = Math.max(1500, Math.min(7000, text.length * 165));
        this.endSafetyTimer = window.setTimeout(() => {
          if (seq === this.playbackSeq) onEnd?.();
        }, estimatedMs);
      }
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  // 离线最终兜底：轻柔的二次元风星光提示和弦（防止极端静音环境下毫无反馈）
  private playAnimeChime(volume: number, onStart?: () => void, onEnd?: () => void): boolean {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      const ctx = new AudioCtx();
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
        ctx.close().catch(() => {});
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

        // 兜底 A：若设备确实装了系统日语语音包，使用 Web Speech API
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

        // 兜底 B：在线日语 TTS 音频流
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

        // 兜底 C：Android 原生 TTS 或轻灵星光音效
        if (
          this.playNativeAndroidTts(
            jaLine,
            'ja',
            opts.pitch,
            opts.rate,
            seq,
            opts.onStart,
            opts.onEnd
          )
        ) {
          opts.onSource?.('native-android');
          return;
        }
        if (this.playAnimeChime(opts.volume, opts.onStart, opts.onEnd)) {
          opts.onSource?.('chime');
          return;
        }
        opts.onSource?.('none');
        opts.onEnd?.();
        return;
      }

      // 3. 中文模式：优先系统 Web Speech（支持软萌女声匹配），失败则降级 Android 原生 TTS / 在线中文 TTS / 星光音效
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

      if (
        this.playNativeAndroidTts(
          targetText,
          'zh',
          opts.pitch,
          opts.rate,
          seq,
          opts.onStart,
          opts.onEnd
        )
      ) {
        opts.onSource?.('native-android');
        return;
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

      if (this.playAnimeChime(opts.volume, opts.onStart, opts.onEnd)) {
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
