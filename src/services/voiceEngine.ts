import type { VoiceLang } from '../types/mihomo';

// 二次元看板娘语音播报引擎（基于 Web Speech API，零外部依赖，支持软萌中文 & 日语萌音）

export interface VoiceOptions {
  enabled: boolean;
  lang: VoiceLang;
  pitch: number;
  rate: number;
  volume: number;
  onStart?: () => void;
  onEnd?: () => void;
}

// 清洗掉颜文字与 Emoji，避免 TTS 朗读奇怪符号
function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\([^)]*[ω∀•̀ㅂ´▽⁄][^)]*\)/g, '')
    .replace(/[✨🌸⚡🌟💎🛡️🎧🗺️✦♪]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// 根据事件中文文案智能生成地道二次元日语语音台词
export function toAnimeJapaneseLine(zhText: string): string {
  if (zhText.includes('切换至') || zhText.includes('星轨已切换') || zhText.includes('已连接到')) {
    return 'ノード切り替え完了！スターライト・ワープ発進だよっ！';
  }
  if (zhText.includes('测速脉冲') || zhText.includes('正在为订阅')) {
    return 'スターライト・パルス発射！レイテンシを測定中だよ、ちょっと待ってね！';
  }
  if (zhText.includes('光速') || zhText.includes('大功告成') || zhText.includes('测速完成')) {
    return 'スピードテスト完了！めっちゃ速いね、司令官！';
  }
  if (zhText.includes('结界切换为') || zhText.includes('规则分流') || zhText.includes('全局')) {
    return 'プロキシ結界、モードチェンジ完了！任せてね、司令官！';
  }
  if (zhText.includes('世界线') || zhText.includes('次元皮肤')) {
    return 'テーマチェンジ完了！気分も新しくなるね！';
  }
  if (zhText.includes('净化') || zhText.includes('断开') || zhText.includes('清空')) {
    return 'キャッシュ浄化完了！空気がとってもスッキリしたね！';
  }
  if (zhText.includes('订阅') || zhText.includes('星图')) {
    return 'サブスクリプションの同期が完了したよ！最新のノードを受信済み！';
  }
  if (zhText.includes('重启')) {
    return 'コア再起動完了！エネルギー百パーセント、いつでも出撃できるよ！';
  }
  if (zhText.includes('摸头') || zhText.includes('头发')) {
    return 'えへへ、撫でてくれてありがとう、司令官！';
  }
  if (zhText.includes('耳朵') || zhText.includes('耳机')) {
    return 'きゃっ、猫耳ヘッドホンはくすぐったいよぉ！';
  }
  if (zhText.includes('失败') || zhText.includes('阻力')) {
    return 'あれれ？接続に少し問題があるみたい。設定を確認してみてね！';
  }
  return 'キラ、いつでも待機中だよ！今日も一緒にネットの星海を旅しようね！';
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
  private supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  public isSupported(): boolean {
    return this.supported;
  }

  public stop(): void {
    if (!this.supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  public speak(zhText: string, opts: VoiceOptions): { spokenText: string; started: boolean } {
    const targetText =
      opts.lang === 'ja' ? toAnimeJapaneseLine(zhText) : sanitizeForSpeech(zhText);

    if (!opts.enabled || !this.supported || !targetText) {
      return { spokenText: targetText, started: false };
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(targetText);
      const voices = window.speechSynthesis.getVoices();
      const voice = pickBestVoice(voices, opts.lang);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = opts.lang === 'ja' ? 'ja-JP' : 'zh-CN';
      }

      utterance.pitch = Math.max(0.5, Math.min(2.0, opts.pitch));
      utterance.rate = Math.max(0.6, Math.min(1.6, opts.rate));
      utterance.volume = Math.max(0, Math.min(1, opts.volume));

      utterance.onstart = () => opts.onStart?.();
      utterance.onend = () => opts.onEnd?.();
      utterance.onerror = () => opts.onEnd?.();

      window.speechSynthesis.speak(utterance);
      return { spokenText: targetText, started: true };
    } catch {
      opts.onEnd?.();
      return { spokenText: targetText, started: false };
    }
  }
}

export const voiceEngine = new AnimeVoiceEngine();
