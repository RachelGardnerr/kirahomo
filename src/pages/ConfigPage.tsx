import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Copy,
  Database,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Music,
  Palette,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserCircle2,
  Volume2,
  X,
} from 'lucide-react';
import { CoreUpdateCard } from '../components/CoreUpdateCard';
import { LIVE2D_PRESET_MODELS } from '../components/RealLive2DLoader';
import { useMihomo } from '../context/MihomoContext';
import {
  clearAllCustomAudioFiles,
  deleteCustomAudioFile,
  listCustomAudioMeta,
  saveCustomAudioFile,
} from '../services/customAudioStore';
import { CUSTOM_VOICE_SLOTS, voiceEngine } from '../services/voiceEngine';
import type {
  CustomAudioMeta,
  CustomVoiceSlot,
  FontPreset,
  LogLevel,
  MascotMode,
  ProxyMode,
  ThemeId,
  VoiceLang,
} from '../types/mihomo';
import {
  applyGithubMirrorUrl,
  compareSemver,
  fetchLatestAppRelease,
  getInstalledAppVersion,
  hasNativeApkInstaller,
  isKiraAndroidApp,
  openExternalUrl,
  type AppUpdateProgressEvent,
} from '../utils/appBridge';
import { formatBytes, formatCoreDisplayLabel, getCommanderName } from '../utils/format';

const FONT_PRESETS: Array<{ id: FontPreset; label: string; sample: string }> = [
  { id: 'wenkai', label: '🌸 霞鹜柔楷 (二次元轻小说风 · 推荐)', sample: '星穹观测站 28ms' },
  { id: 'maru', label: '🍬 日系萌圆 (软萌圆润字体)', sample: '星穹观测站 28ms' },
  { id: 'misans', label: '💎 现代柔润 (MiSans 科技清爽)', sample: '星穹观测站 28ms' },
  { id: 'xiaowei', label: '🏮 典雅和风 (站酷小薇柔雅)', sample: '星穹观测站 28ms' },
  { id: 'custom', label: '✨ 自定义字体 (本地上传 / 链接 / 系统字体)', sample: '星穹观测站 28ms' },
];

const THEME_PRESETS: Array<{
  id: ThemeId;
  name: string;
  subtitle: string;
  swatches: [string, string, string];
  previewBg: string;
}> = [
  {
    id: 'starlight',
    name: '🌌 星夜观测站',
    subtitle: '深靛星穹 × 樱粉星光玻璃',
    swatches: ['#0f172a', '#ff7eb6', '#38bdf8'],
    previewBg: 'linear-gradient(135deg, #17163b 0%, #37256b 55%, #1e4068 100%)',
  },
  {
    id: 'sakura',
    name: '🌸 樱花晴空',
    subtitle: '新海诚晴空云海 × 浅色玻璃',
    swatches: ['#f8fafc', '#ec4899', '#0284c7'],
    previewBg: 'linear-gradient(135deg, #7dd3fc 0%, #fde2f3 58%, #ffffff 100%)',
  },
  {
    id: 'miku-breeze',
    name: '🩵 蔚蓝海风',
    subtitle: '学园晴海青绿 × 音符气泡',
    swatches: ['#e0f7ff', '#06b6d4', '#14b8a6'],
    previewBg: 'linear-gradient(135deg, #ccfbf1 0%, #67e8f9 54%, #38bdf8 100%)',
  },
  {
    id: 'sunset-vermilion',
    name: '🌅 黄昏恋歌',
    subtitle: '逢魔时刻暮紫 × 晚霞彗星',
    swatches: ['#2a1442', '#fb923c', '#f472b6'],
    previewBg: 'linear-gradient(135deg, #311954 0%, #c0396f 54%, #fb923c 100%)',
  },
  {
    id: 'matcha-kyoto',
    name: '🍵 抹茶和风',
    subtitle: '京都竹影清茶 × 护眼和纸',
    swatches: ['#f7fee7', '#10b981', '#84cc16'],
    previewBg: 'linear-gradient(135deg, #dcfce7 0%, #bef264 56%, #fef9c3 100%)',
  },
  {
    id: 'cyber-berry',
    name: '🍓 电波甜莓',
    subtitle: '秋叶原霓虹暗夜 × 洋红电波',
    swatches: ['#190b28', '#ff4d9d', '#22d3ee'],
    previewBg: 'linear-gradient(135deg, #240834 0%, #6b1457 52%, #133c55 100%)',
  },
];

const PANEL_REPO = 'RachelGardnerr/kirahomo';
const PANEL_RELEASE_ZIP_URL = `https://github.com/${PANEL_REPO}/releases/latest/download/dist.zip`;
const PANEL_GHPAGES_ZIP_URL = `https://github.com/${PANEL_REPO}/archive/refs/heads/gh-pages.zip`;

function formatBuildTime(iso?: string): string {
  if (!iso) return '未知';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export const ConfigPage: React.FC = () => {
  const {
    activeProfile,
    version,
    config,
    settings,
    updateConfig,
    switchMode,
    reloadConfig,
    flushFakeIp,
    flushDns,
    upgradeGeo,
    upgradeUI,
    restartCore,
    updateSettings,
    resetSettings,
    notify,
    speakMascot,
    testVoice,
  } = useMihomo();

  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAudioSlotRef = useRef<CustomVoiceSlot>('default');

  const [customAudioMeta, setCustomAudioMeta] = useState<
    Partial<Record<CustomVoiceSlot, CustomAudioMeta>>
  >({});
  const [showAllVoiceSlots, setShowAllVoiceSlots] = useState(false);
  const [playingSlot, setPlayingSlot] = useState<CustomVoiceSlot | null>(null);
  const [voiceDiag, setVoiceDiag] = useState(() => voiceEngine.getDiagnostics());

  useEffect(() => {
    let active = true;
    listCustomAudioMeta().then((meta) => {
      if (active) setCustomAudioMeta(meta);
    });
    const refreshDiag = () => setVoiceDiag(voiceEngine.getDiagnostics());
    refreshDiag();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshDiag);
      return () => {
        active = false;
        window.speechSynthesis.removeEventListener?.('voiceschanged', refreshDiag);
      };
    }
    return () => {
      active = false;
    };
  }, []);

  const configuredCustomSlotsCount = CUSTOM_VOICE_SLOTS.filter(
    (s) => Boolean(customAudioMeta[s.id]) || Boolean(settings.customVoiceUrls?.[s.id]?.trim())
  ).length;

  const triggerAudioUpload = (slot: CustomVoiceSlot) => {
    pendingAudioSlotRef.current = slot;
    audioInputRef.current?.click();
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      notify('音频文件超过 15MB，建议裁剪为短语音片段（如 MP3 / OGG / WAV）', 'warning');
      return;
    }
    const slot = pendingAudioSlotRef.current;
    try {
      const meta = await saveCustomAudioFile(slot, file);
      setCustomAudioMeta((prev) => ({ ...prev, [slot]: meta }));
      if (!settings.customVoiceEnabled) {
        updateSettings({ customVoiceEnabled: true });
      }
      const slotLabel = CUSTOM_VOICE_SLOTS.find((s) => s.id === slot)?.label || slot;
      notify(`已保存自定义声音「${file.name}」至 ${slotLabel}`, 'success');
      // 上传后立刻试听反馈
      setPlayingSlot(slot);
      await voiceEngine.previewCustomSlot(
        slot,
        settings.customVoiceUrls?.[slot],
        settings.voiceVolume,
        settings.voiceRate,
        () => setPlayingSlot(slot),
        () => setPlayingSlot((cur) => (cur === slot ? null : cur))
      );
    } catch (err) {
      notify(`保存声音文件失败：${err instanceof Error ? err.message : '未知错误'}`, 'error');
    }
  };

  const handleCustomVoiceUrlChange = (slot: CustomVoiceSlot, url: string) => {
    updateSettings({
      customVoiceUrls: {
        ...(settings.customVoiceUrls || {}),
        [slot]: url,
      },
    });
  };

  const handlePreviewCustomSlot = async (slot: CustomVoiceSlot) => {
    const ok = await voiceEngine.previewCustomSlot(
      slot,
      settings.customVoiceUrls?.[slot],
      settings.voiceVolume,
      settings.voiceRate,
      () => setPlayingSlot(slot),
      () => setPlayingSlot((cur) => (cur === slot ? null : cur))
    );
    if (!ok) {
      setPlayingSlot(null);
      notify('无法播放该自定义声音，请检查文件格式或音频链接是否可访问', 'warning');
    }
  };

  const handleClearCustomSlot = async (slot: CustomVoiceSlot) => {
    await deleteCustomAudioFile(slot);
    setCustomAudioMeta((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    if (settings.customVoiceUrls?.[slot]) {
      const nextUrls = { ...(settings.customVoiceUrls || {}) };
      delete nextUrls[slot];
      updateSettings({ customVoiceUrls: nextUrls });
    }
    notify('已清除该场景的自定义声音', 'info');
  };

  const handleClearAllCustomSounds = async () => {
    await clearAllCustomAudioFiles();
    setCustomAudioMeta({});
    updateSettings({ customVoiceUrls: {}, customVoiceEnabled: false });
    notify('已清空全部自定义声音文件', 'info');
  };

  const isAndroidApp = isKiraAndroidApp();
  const nativeApkInstallerReady = hasNativeApkInstaller();
  const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.5.1';
  const installedAppVersion = isAndroidApp ? getInstalledAppVersion(currentVersion) : currentVersion;
  const currentBuildTime = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '';

  const [checkingPanel, setCheckingPanel] = useState(false);
  const [upgradingPanel, setUpgradingPanel] = useState(false);
  const [panelUpgradedReady, setPanelUpgradedReady] = useState(false);
  const [remotePanelInfo, setRemotePanelInfo] = useState<{
    tag?: string;
    sha: string;
    date: string;
    hasUpdate: boolean;
    htmlUrl?: string;
    apkName?: string;
    apkUrl?: string;
    apkSize?: number;
    error?: string;
  } | null>(null);
  const [appUpdateProgress, setAppUpdateProgress] = useState<AppUpdateProgressEvent | null>(() =>
    isAndroidApp && typeof window !== 'undefined' && window.KiraNativeApp?.isDownloading?.()
      ? { state: 'downloading', progress: 0, message: '正在后台下载安装包...' }
      : null
  );
  const appAutoCheckedRef = useRef(false);

  const isAppDownloading = appUpdateProgress?.state === 'downloading';

  // 注册 Android 原生 APK 下载与安装进度回调
  useEffect(() => {
    if (!isAndroidApp || typeof window === 'undefined') return;
    const handler = (evt: AppUpdateProgressEvent) => {
      if (!evt || !evt.state) return;
      setAppUpdateProgress(evt);
      if (evt.state === 'installing') {
        notify('APK 下载完成，正在呼起系统安装器...', 'success');
        speakMascot('新版 APP 安装包已经下载好啦，确认安装就可以升级咯~ ✨', 'excited');
      } else if (evt.state === 'permission') {
        notify('请在系统设置中允许 KiraHomo 安装未知应用，授权返回后将自动继续安装', 'warning');
      } else if (evt.state === 'error') {
        notify(`APP 更新失败：${evt.message || '请稍后重试或改用浏览器下载'}`, 'error');
      }
    };
    window.__kiraAppUpdateCallback = handler;
    return () => {
      if (window.__kiraAppUpdateCallback === handler) {
        delete window.__kiraAppUpdateCallback;
      }
    };
  }, [isAndroidApp, notify, speakMascot]);

  const handleCheckPanelUpdate = async (silent = false) => {
    setCheckingPanel(true);
    try {
      if (isAndroidApp) {
        const rel = await fetchLatestAppRelease(PANEL_REPO);
        const hasUpdate = compareSemver(rel.tag, installedAppVersion) > 0;
        const nextInfo = {
          tag: rel.tag,
          sha: rel.tag,
          date: rel.date,
          hasUpdate,
          htmlUrl: rel.htmlUrl,
          apkName: rel.apkName,
          apkUrl: rel.apkUrl,
          apkSize: rel.apkSize,
        };
        setRemotePanelInfo(nextInfo);
        if (!silent) {
          if (hasUpdate) {
            notify(`发现新版 APP (${rel.tag})，可点击「立即更新 APP」下载安装`, 'info');
            speakMascot(`检测到 KiraHomo APP 有新版本 ${rel.tag} 发布啦！点击更新 APP 立刻升级吧~ ✨`, 'excited');
          } else {
            const commander = getCommanderName(settings.commanderName);
            notify(`当前 KiraHomo APP (v${installedAppVersion}) 已是最新版本 ✨`, 'success');
            speakMascot(`检查完毕！${commander}正在使用的就是最新版本的 APP 哦~ 🌸`, 'happy');
          }
        }
        return nextInfo;
      }

      const [releaseRes, commitRes] = await Promise.allSettled([
        fetch(`https://api.github.com/repos/${PANEL_REPO}/releases/latest`, {
          headers: { Accept: 'application/vnd.github+json' },
        }),
        fetch(`https://api.github.com/repos/${PANEL_REPO}/commits/gh-pages`, {
          headers: { Accept: 'application/vnd.github+json' },
        }),
      ]);

      let latestTag = '';
      let remoteDate = '';
      let shortSha = 'latest';

      if (releaseRes.status === 'fulfilled' && releaseRes.value.ok) {
        const rel = (await releaseRes.value.json()) as {
          tag_name?: string;
          published_at?: string;
        };
        latestTag = rel.tag_name || '';
        remoteDate = rel.published_at || '';
      }

      if (commitRes.status === 'fulfilled' && commitRes.value.ok) {
        const data = (await commitRes.value.json()) as {
          sha?: string;
          commit?: { committer?: { date?: string }; author?: { date?: string } };
        };
        shortSha = (data.sha || '').slice(0, 7) || 'latest';
        const ghDate = data.commit?.committer?.date || data.commit?.author?.date || '';
        if (!remoteDate || (ghDate && new Date(ghDate).getTime() > new Date(remoteDate).getTime())) {
          remoteDate = ghDate;
        }
      }

      if (!latestTag && !remoteDate) {
        throw new Error('未能获取到远程版本信息');
      }

      const localTs = currentBuildTime ? new Date(currentBuildTime).getTime() : 0;
      const remoteTs = remoteDate ? new Date(remoteDate).getTime() : 0;
      const hasNewerTag = Boolean(latestTag && compareSemver(latestTag, currentVersion) > 0);
      const hasNewerBuild = Boolean(remoteTs && localTs && remoteTs - localTs > 180_000);
      const hasUpdate = hasNewerTag || hasNewerBuild;

      const nextInfo = {
        tag: latestTag || undefined,
        sha: shortSha,
        date: remoteDate,
        hasUpdate,
      };
      setRemotePanelInfo(nextInfo);
      if (!silent) {
        if (hasUpdate) {
          notify(`发现新版本 (${latestTag || shortSha})，可点击「立即更新面板」`, 'info');
          speakMascot('检测到星穹观测站有新版本发布啦！点击更新面板立刻同步吧~ ✨', 'excited');
        } else {
          const commander = getCommanderName(settings.commanderName);
          notify(`当前 KiraHomo 面板 (v${currentVersion}) 已是最新版本 ✨`, 'success');
          speakMascot(`检查完毕！${commander}正在使用的就是最新版本的面板哦~ 🌸`, 'happy');
        }
      }
      return nextInfo;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '无法连接 GitHub API';
      const errInfo = { sha: '', date: '', hasUpdate: false, error: msg };
      if (!silent) {
        setRemotePanelInfo(errInfo);
        notify(`检查远程版本失败：${msg}`, 'warning');
      }
      return errInfo;
    } finally {
      setCheckingPanel(false);
    }
  };

  // APP 模式下进入设置页自动静默检测一次最新版本
  useEffect(() => {
    if (!isAndroidApp || appAutoCheckedRef.current) return;
    appAutoCheckedRef.current = true;
    void handleCheckPanelUpdate(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAndroidApp]);

  const handleBrowserDownloadApk = () => {
    const rawUrl =
      remotePanelInfo?.apkUrl ||
      remotePanelInfo?.htmlUrl ||
      `https://github.com/${PANEL_REPO}/releases/latest`;
    const effectiveUrl = applyGithubMirrorUrl(rawUrl, settings.githubMirrorPrefix);
    openExternalUrl(effectiveUrl);
  };

  const handleUpdateApp = async () => {
    if (isAppDownloading) {
      notify('正在下载新版 APK 安装包，请稍候...', 'info');
      return;
    }

    let info = remotePanelInfo;
    if (!info || info.error || !info.hasUpdate) {
      info = await handleCheckPanelUpdate(true);
    }

    if (!info || info.error) {
      notify(
        `检测 APP 新版本失败：${info?.error || '无法连接 GitHub'}，请检查网络或打开 Releases 手动下载`,
        'warning'
      );
      return;
    }

    if (!info.hasUpdate) {
      const commander = getCommanderName(settings.commanderName);
      notify(`当前 KiraHomo APP (v${installedAppVersion}) 已是最新版本 ✨`, 'success');
      speakMascot(`${commander}当前安装的已经是最新的 KiraHomo APP 啦~ 🌸`, 'happy');
      return;
    }

    if (!info.apkUrl) {
      notify(`最新版本 ${info.tag || ''} 暂未提供 APK 资产，已为你打开 Releases 页面`, 'warning');
      openExternalUrl(info.htmlUrl || `https://github.com/${PANEL_REPO}/releases`);
      return;
    }

    const effectiveUrl = applyGithubMirrorUrl(info.apkUrl, settings.githubMirrorPrefix);
    const apkName = info.apkName || `KiraHomo-${info.tag || 'latest'}.apk`;

    if (nativeApkInstallerReady && window.KiraNativeApp?.downloadAndInstallApk) {
      setAppUpdateProgress({
        state: 'downloading',
        progress: 0,
        downloadedBytes: 0,
        totalBytes: info.apkSize || 0,
        message: '正在启动应用内下载...',
      });
      const started = window.KiraNativeApp.downloadAndInstallApk(effectiveUrl, apkName);
      if (!started) {
        setAppUpdateProgress(null);
        notify('原生下载器繁忙或暂不可用，已切换为浏览器下载 APK', 'warning');
        openExternalUrl(effectiveUrl);
      } else {
        notify(`开始下载新版安装包 ${apkName}`, 'info');
      }
    } else {
      notify(`正在通过系统浏览器下载新版安装包 ${apkName}`, 'info');
      openExternalUrl(effectiveUrl);
    }
  };

  const handleUpgradeUI = async () => {
    setUpgradingPanel(true);
    try {
      const ok = await upgradeUI();
      if (ok) {
        setPanelUpgradedReady(true);
      }
    } finally {
      setUpgradingPanel(false);
    }
  };

  const handleHardReload = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('_refresh', String(Date.now()));
    window.location.replace(url.toString());
  };

  const handleCopyExternalUiConfig = async () => {
    const snippet = [
      'external-ui: ui',
      'external-ui-name: kirahomo',
      `external-ui-url: "${PANEL_RELEASE_ZIP_URL}"`,
      `# 备用 gh-pages 实时构建地址: "${PANEL_GHPAGES_ZIP_URL}"`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(snippet);
      notify('已复制 Releases 远程拉取配置到剪贴板', 'success');
    } catch {
      notify('复制失败，请手动复制配置链接', 'warning');
    }
  };

  const handleFontUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.8 * 1024 * 1024) {
      notify('字体文件超过 3.8MB（超出浏览器本地存储上限），建议使用 woff2 子集或在线 CSS 链接', 'warning');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const baseName = file.name.replace(/\.(woff2?|ttf|otf)$/i, '');
        updateSettings({
          fontPreset: 'custom',
          customFontDataUrl: reader.result,
          customFontName: settings.customFontName || baseName,
        });
        notify(`已加载本地自定义字体：${file.name}`, 'success');
        speakMascot('哇~ 你的专属自定义字体换上去太好看啦！✨', 'excited');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'customWallpaper' | 'customAvatar',
    label: string
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      notify(`${label}文件过大，请选择 4.5MB 以内的图片`, 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSettings({ [field]: reader.result });
        notify(`已应用自定义${label}！`, 'success');
        speakMascot(`哇~ 新的${label}换上去超级好看呢！✨`, 'excited');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="page-stack">
      <div className="config-two-col">
        {/* 左栏：Mihomo 内核运行控制 + 语音播报与 Live2D 控制 */}
        <div className="config-col">
          <section className="panel-card glass-card">
            <div className="panel-card-header">
              <div className="panel-title-wrap">
                <Sliders size={18} className="accent-cyan-icon" />
                <div>
                  <h2>Mihomo 内核配置</h2>
                  <p>实时热修改运行参数（通过 PATCH /configs 同步）</p>
                </div>
              </div>
            </div>

            <div className="setting-list">
              <div className="setting-row">
                <div>
                  <div className="setting-title">运行代理模式</div>
                  <div className="setting-desc">切换规则分流 / 全局代理 / 直连放行</div>
                </div>
                <select
                  className="anime-select"
                  value={config?.mode || 'rule'}
                  onChange={(e) => switchMode(e.target.value as ProxyMode)}
                >
                  <option value="rule">🌸 Rule (规则分流)</option>
                  <option value="global">🌌 Global (全局代理)</option>
                  <option value="direct">🍃 Direct (全部直连)</option>
                </select>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">日志输出等级</div>
                  <div className="setting-desc">控制 WebSocket 日志流推送粒度</div>
                </div>
                <select
                  className="anime-select"
                  value={config?.['log-level'] || 'info'}
                  onChange={(e) => updateConfig({ 'log-level': e.target.value as LogLevel })}
                >
                  <option value="debug">debug</option>
                  <option value="info">info</option>
                  <option value="warning">warning</option>
                  <option value="error">error</option>
                  <option value="silent">silent</option>
                </select>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">允许局域网共享 (Allow LAN)</div>
                  <div className="setting-desc">允许同一 Wi-Fi 下的手机/主机连接本机代理</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(config?.['allow-lan'])}
                    onChange={(e) => updateConfig({ 'allow-lan': e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">启用 IPv6 协议栈</div>
                  <div className="setting-desc">允许解析和转发 IPv6 流量数据包</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(config?.ipv6)}
                    onChange={(e) => updateConfig({ ipv6: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">TUN 虚拟网卡接管</div>
                  <div className="setting-desc">
                    堆栈：{config?.tun?.stack || 'mixed'} · 设备：{config?.tun?.device || 'Mihomo'}
                  </div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(config?.tun?.enable)}
                    onChange={(e) =>
                      updateConfig({
                        tun: { ...(config?.tun || {}), enable: e.target.checked },
                      })
                    }
                  />
                  <span className="switch-slider" />
                </label>
              </div>
            </div>

            {/* 端口总览 */}
            <div className="ports-grid mono">
              <div className="port-chip">
                <span>Mixed</span>
                <strong>{config?.['mixed-port'] || '--'}</strong>
              </div>
              <div className="port-chip">
                <span>HTTP</span>
                <strong>{config?.port || '--'}</strong>
              </div>
              <div className="port-chip">
                <span>SOCKS</span>
                <strong>{config?.['socks-port'] || '--'}</strong>
              </div>
              <div className="port-chip">
                <span>Redir</span>
                <strong>{config?.['redir-port'] || '--'}</strong>
              </div>
            </div>
          </section>

          {/* 看板娘语音播报与 Live2D 设定 */}
          <section className="panel-card glass-card">
            <div className="panel-card-header">
              <div className="panel-title-wrap">
                <Volume2 size={18} className="accent-pink-icon" />
                <div>
                  <h2>Live2D 互动 & 语音播报 🎧</h2>
                  <p>支持视线追踪、眨眼、语音唇动同步与中日双语萌音播报</p>
                </div>
              </div>
              <button type="button" className="btn-secondary small" onClick={testVoice}>
                <Volume2 size={13} /> 试听语音
              </button>
            </div>

            <div className="setting-list">
              <div className="setting-row">
                <div>
                  <div className="setting-title">看板娘展示引擎</div>
                  <div className="setting-desc">
                    2.5D 精绘立牌含多表情自然眨眼与口型同步；真 Live2D 加载 Cubism WebGL 骨骼模型
                  </div>
                </div>
                <select
                  className="anime-select"
                  value={settings.mascotMode}
                  onChange={(e) => updateSettings({ mascotMode: e.target.value as MascotMode })}
                >
                  <option value="portrait">✨ Kira 多表情 2.5D 精绘立牌 (推荐)</option>
                  <option value="live2d">🎭 真 Live2D 骨骼模型 (Cubism WebGL)</option>
                </select>
              </div>

              {settings.mascotMode === 'live2d' && (
                <>
                  <div className="setting-row">
                    <div>
                      <div className="setting-title">精选 Live2D 模型预设</div>
                      <div className="setting-desc">在线加载开源 Cubism 3/4 骨骼动画角色</div>
                    </div>
                    <select
                      className="anime-select"
                      value={
                        LIVE2D_PRESET_MODELS.some((m) => m.url === settings.live2dModelUrl)
                          ? settings.live2dModelUrl
                          : 'custom'
                      }
                      onChange={(e) => {
                        if (e.target.value !== 'custom') {
                          updateSettings({ live2dModelUrl: e.target.value });
                        }
                      }}
                    >
                      {LIVE2D_PRESET_MODELS.map((m) => (
                        <option key={m.id} value={m.url}>
                          {m.name}
                        </option>
                      ))}
                      <option value="custom">🔗 自定义 model3.json 地址</option>
                    </select>
                  </div>

                  <div className="form-field">
                    <label>自定义 Live2D 模型 JSON 地址 (.model3.json / .model.json)</label>
                    <input
                      type="text"
                      value={settings.live2dModelUrl}
                      onChange={(e) => updateSettings({ live2dModelUrl: e.target.value })}
                      placeholder="https://.../xxx.model3.json"
                    />
                  </div>
                </>
              )}

              <div className="setting-row">
                <div>
                  <div className="setting-title">开启事件语音播报</div>
                  <div className="setting-desc">切换节点、测速、更新订阅及互动时由看板娘语音播报</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={settings.voiceEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      updateSettings({ voiceEnabled: next });
                      if (next) {
                        const commander = getCommanderName(settings.commanderName);
                        speakMascot(`语音播报已开启！请多多指教哦，${commander}~ ✨`, 'excited', true);
                      }
                    }}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">播报声线语言</div>
                  <div className="setting-desc">
                    日语内置离线二次元神经语音（免装手机日语包），中文自动匹配系统女声
                  </div>
                </div>
                <select
                  className="anime-select"
                  value={settings.voiceLang}
                  onChange={(e) => {
                    const nextLang = e.target.value as VoiceLang;
                    updateSettings({ voiceLang: nextLang });
                  }}
                >
                  <option value="zh">🇨🇳 软萌中文播报</option>
                  <option value="ja">🇯🇵 日语二次元萌音 (内置离线日语包)</option>
                </select>
              </div>

              <div className="voice-diag-banner">
                <Sparkles size={13} />
                <span>
                  {settings.customVoiceEnabled && configuredCustomSlotsCount > 0
                    ? `优先使用自定义声音文件（已配置 ${configuredCustomSlotsCount} 个场景），未配置场景自动回退当前语种`
                    : settings.voiceLang === 'ja'
                    ? `已内置 12 组离线日语神经萌音 (Nanami)，无需手机安装日语 TTS 即可发声${
                        voiceDiag.jaVoicesCount > 0
                          ? ` · 系统另检测到 ${voiceDiag.jaVoicesCount} 个日语引擎`
                          : ''
                      }`
                    : voiceDiag.zhVoicesCount > 0
                    ? `已检测到 ${voiceDiag.zhVoicesCount} 个系统中文语音引擎`
                    : voiceDiag.nativeBridgeAvailable
                    ? '已就绪：Android App 原生语音引擎'
                    : '未检测到系统中文 TTS，将自动启用云端语音或提示音兜底（也可上传自定义音频）'}
                </span>
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label>声线音调 (Pitch)：{settings.voicePitch.toFixed(2)}</label>
                  <input
                    type="range"
                    min={0.8}
                    max={1.6}
                    step={0.04}
                    value={settings.voicePitch}
                    onChange={(e) => updateSettings({ voicePitch: Number(e.target.value) })}
                  />
                </div>
                <div className="form-field">
                  <label>播报语速 (Rate)：{settings.voiceRate.toFixed(2)}x</label>
                  <input
                    type="range"
                    min={0.8}
                    max={1.4}
                    step={0.04}
                    value={settings.voiceRate}
                    onChange={(e) => updateSettings({ voiceRate: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="form-field">
                <label>播报音量 (Volume)：{Math.round((settings.voiceVolume ?? 0.88) * 100)}%</label>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={settings.voiceVolume ?? 0.88}
                  onChange={(e) => updateSettings({ voiceVolume: Number(e.target.value) })}
                />
              </div>

              {/* 用户自定义声音文件管理 */}
              <div className="setting-row">
                <div>
                  <div className="setting-title">启用自定义声音文件 🎵</div>
                  <div className="setting-desc">
                    上传本地音频（MP3/WAV/OGG/M4A）或填入音频直链，替代默认语音播报
                  </div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.customVoiceEnabled)}
                    onChange={(e) => updateSettings({ customVoiceEnabled: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.webm"
                style={{ display: 'none' }}
                onChange={handleAudioFileUpload}
              />

              <div className="custom-voice-box">
                <div className="custom-voice-header">
                  <div className="custom-voice-title">
                    <Music size={14} className="accent-pink-icon" />
                    <span>自定义声音槽位（本地 IndexedDB 持久化）</span>
                    <span className="mini-tag mono">{configuredCustomSlotsCount}/8</span>
                  </div>
                  {configuredCustomSlotsCount > 0 && (
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={handleClearAllCustomSounds}
                    >
                      清空全部
                    </button>
                  )}
                </div>

                <div className="custom-voice-list">
                  {(showAllVoiceSlots ? CUSTOM_VOICE_SLOTS : CUSTOM_VOICE_SLOTS.slice(0, 2)).map(
                    (slotDef) => {
                      const localMeta = customAudioMeta[slotDef.id];
                      const remoteUrl = settings.customVoiceUrls?.[slotDef.id] || '';
                      const hasSound = Boolean(localMeta) || Boolean(remoteUrl.trim());
                      const isPlaying = playingSlot === slotDef.id;

                      return (
                        <div
                          key={slotDef.id}
                          className={`custom-voice-slot ${hasSound ? 'configured' : ''}`}
                        >
                          <div className="custom-voice-slot-top">
                            <div className="custom-voice-slot-info">
                              <strong>{slotDef.label}</strong>
                              <small>{slotDef.desc}</small>
                            </div>
                            <div className="custom-voice-slot-actions">
                              <button
                                type="button"
                                className="btn-secondary small"
                                onClick={() => triggerAudioUpload(slotDef.id)}
                              >
                                <Upload size={12} /> 上传
                              </button>
                              {hasSound && (
                                <>
                                  <button
                                    type="button"
                                    className={`icon-btn tiny ${isPlaying ? 'active' : ''}`}
                                    onClick={() => handlePreviewCustomSlot(slotDef.id)}
                                    title="试听此声音"
                                  >
                                    <Play size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn tiny danger-ghost"
                                    onClick={() => handleClearCustomSlot(slotDef.id)}
                                    title="移除此声音"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {localMeta && (
                            <div className="custom-voice-file-pill mono">
                              <Music size={11} />
                              <span className="truncate">{localMeta.name}</span>
                              <span>{formatBytes(localMeta.size)}</span>
                            </div>
                          )}

                          <input
                            type="text"
                            className="custom-voice-url-input"
                            value={remoteUrl}
                            onChange={(e) =>
                              handleCustomVoiceUrlChange(slotDef.id, e.target.value)
                            }
                            placeholder="或粘贴在线音频直链（.mp3 / .wav / .ogg，本地文件优先）"
                          />
                        </div>
                      );
                    }
                  )}
                </div>

                <button
                  type="button"
                  className="assets-toggle-btn"
                  onClick={() => setShowAllVoiceSlots((v) => !v)}
                >
                  <span>
                    {showAllVoiceSlots
                      ? '收起更多分场景声音槽位'
                      : `展开全部 8 个场景声音槽位（测速 / 切换模式 / 订阅 / 摸头互动等）`}
                  </span>
                  {showAllVoiceSlots ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
              </div>
            </div>
          </section>

          {/* 测速与维护工具箱 */}
          <section className="panel-card glass-card">
            <div className="panel-card-header">
              <div className="panel-title-wrap">
                <Shield size={18} className="accent-purple-icon" />
                <div>
                  <h2>测速与核心维护</h2>
                  <p>延迟测试基准地址与一键维护操作</p>
                </div>
              </div>
            </div>

            <div className="setting-list">
              <div className="form-field">
                <label>节点测速 URL (Latency Test URL)</label>
                <input
                  type="text"
                  value={settings.latencyTestUrl}
                  onChange={(e) => updateSettings({ latencyTestUrl: e.target.value })}
                  placeholder="https://www.gstatic.com/generate_204"
                />
              </div>

              <div className="form-field">
                <label>测速超时时间：{settings.latencyTimeout} ms</label>
                <input
                  type="range"
                  min={1500}
                  max={10000}
                  step={500}
                  value={settings.latencyTimeout}
                  onChange={(e) => updateSettings({ latencyTimeout: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="maintenance-btns">
              <button type="button" className="btn-secondary" onClick={reloadConfig}>
                <RotateCcw size={14} /> 重载配置
              </button>
              <button type="button" className="btn-secondary" onClick={flushFakeIp}>
                <Sparkles size={14} /> 清空 Fake-IP
              </button>
              <button type="button" className="btn-secondary" onClick={flushDns}>
                <Database size={14} /> 清空 DNS
              </button>
              <button type="button" className="btn-secondary" onClick={upgradeGeo}>
                <Shield size={14} /> 更新 GEO 库
              </button>
              {isAndroidApp ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleUpdateApp}
                  disabled={isAppDownloading || checkingPanel}
                >
                  <Smartphone size={14} className={isAppDownloading ? 'spin-icon' : ''} />{' '}
                  {isAppDownloading
                    ? `更新 APP 中${
                        typeof appUpdateProgress?.progress === 'number' &&
                        appUpdateProgress.progress > 0
                          ? ` (${appUpdateProgress.progress}%)`
                          : '...'
                      }`
                    : checkingPanel
                    ? '检测 APP 更新...'
                    : '更新 APP'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleUpgradeUI}
                  disabled={upgradingPanel}
                >
                  <CloudDownload size={14} className={upgradingPanel ? 'spin-icon' : ''} />{' '}
                  {upgradingPanel ? '更新面板中...' : '更新面板'}
                </button>
              )}
              <button type="button" className="btn-danger" onClick={restartCore}>
                <Power size={14} /> 重启核心
              </button>
            </div>
          </section>

          {/* Mihomo 核心版本检测与更新（内置官方 / liuran001 / 自定义链接） */}
          <CoreUpdateCard />

          {/* 面板 / APP 版本与在线更新 */}
          <section className="panel-card glass-card">
            <div className="panel-card-header">
              <div className="panel-title-wrap">
                {isAndroidApp ? (
                  <Smartphone size={18} className="accent-cyan-icon" />
                ) : (
                  <CloudDownload size={18} className="accent-cyan-icon" />
                )}
                <div>
                  <h2>{isAndroidApp ? '更新 KiraHomo APP 📱' : '更新 KiraHomo 面板 ✨'}</h2>
                  <p>
                    {isAndroidApp
                      ? '已检测到 Android 独立客户端，自动检查 GitHub Releases 新版 APK 并支持应用内下载安装'
                      : '调用 Mihomo 原生接口 (POST /upgrade/ui) 一键拉取最新面板'}
                  </p>
                </div>
              </div>
              <span className="pill-badge cyan mono">
                {isAndroidApp ? `APP v${installedAppVersion}` : `v${currentVersion}`}
              </span>
            </div>

            <div className="panel-update-meta">
              {isAndroidApp && (
                <div className="update-meta-row">
                  <span>当前运行环境</span>
                  <strong className="mono">
                    Android 独立 APP ({nativeApkInstallerReady ? '支持应用内直装' : '浏览器下载更新'})
                  </strong>
                </div>
              )}
              <div className="update-meta-row">
                <span>当前本地构建</span>
                <strong className="mono">{formatBuildTime(currentBuildTime)}</strong>
              </div>
              <div className="update-meta-row">
                <span>当前内核版本</span>
                <strong className="mono">{formatCoreDisplayLabel(activeProfile, version)}</strong>
              </div>
              {remotePanelInfo && !remotePanelInfo.error && (
                <div className="update-meta-row">
                  <span>
                    GitHub 最新版本 ({remotePanelInfo.tag || remotePanelInfo.sha})
                  </span>
                  <div className="update-status-inline">
                    <strong className="mono">{formatBuildTime(remotePanelInfo.date)}</strong>
                    {remotePanelInfo.hasUpdate ? (
                      <span className="pill-badge pink">
                        {isAndroidApp ? '发现新版 APP' : '发现新版本'}
                      </span>
                    ) : (
                      <span className="mini-tag active">
                        <CheckCircle2 size={11} /> 已是最新
                      </span>
                    )}
                  </div>
                </div>
              )}
              {isAndroidApp && remotePanelInfo && !remotePanelInfo.error && remotePanelInfo.apkName && (
                <div className="update-meta-row">
                  <span>最新 APK 安装包</span>
                  <strong className="mono">
                    {remotePanelInfo.apkName}
                    {remotePanelInfo.apkSize ? ` (${formatBytes(remotePanelInfo.apkSize)})` : ''}
                  </strong>
                </div>
              )}
              {isAndroidApp && settings.githubMirrorPrefix?.trim() && (
                <div className="update-meta-row">
                  <span>APK 下载镜像加速</span>
                  <strong className="mono">{settings.githubMirrorPrefix.trim()}</strong>
                </div>
              )}
              {remotePanelInfo?.error && (
                <div className="probe-banner fail">
                  <span>
                    {isAndroidApp
                      ? `检测 APP 新版本失败：${remotePanelInfo.error}（可点击下方 GitHub Releases 手动查看下载）`
                      : `远程版本检测失败：${remotePanelInfo.error}（仍可直接点击下方按钮让 Mihomo 拉取更新）`}
                  </span>
                </div>
              )}
            </div>

            {isAndroidApp && appUpdateProgress?.state === 'downloading' && (
              <div className="app-update-progress">
                <div className="app-update-progress-meta">
                  <span>{appUpdateProgress.message || '正在下载新版 APK 安装包...'}</span>
                  <strong className="mono">
                    {typeof appUpdateProgress.progress === 'number'
                      ? `${Math.max(0, Math.min(100, appUpdateProgress.progress))}%`
                      : '...'}
                    {appUpdateProgress.downloadedBytes
                      ? ` · ${formatBytes(appUpdateProgress.downloadedBytes)}${
                          appUpdateProgress.totalBytes && appUpdateProgress.totalBytes > 0
                            ? ` / ${formatBytes(appUpdateProgress.totalBytes)}`
                            : ''
                        }`
                      : ''}
                  </strong>
                </div>
                <div className="app-update-progress-bar">
                  <div
                    className="app-update-progress-fill"
                    style={{
                      width: `${Math.max(
                        6,
                        Math.min(100, appUpdateProgress.progress ?? 0)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {isAndroidApp && appUpdateProgress?.state === 'installing' && (
              <div className="probe-banner ok panel-ready-banner">
                <CheckCircle2 size={15} />
                <span>
                  {appUpdateProgress.message ||
                    'APK 安装包已下载完毕，正在呼起系统安装器，请按提示完成升级！'}
                </span>
              </div>
            )}

            {isAndroidApp && appUpdateProgress?.state === 'permission' && (
              <div className="probe-banner warn panel-ready-banner">
                <span>
                  {appUpdateProgress.message ||
                    '请在系统设置中允许 KiraHomo「安装未知应用」，授权返回后将自动继续安装'}
                </span>
              </div>
            )}

            {isAndroidApp && appUpdateProgress?.state === 'error' && (
              <div className="probe-banner fail panel-ready-banner">
                <span>{appUpdateProgress.message || '应用内下载或安装 APK 失败'}</span>
                <button
                  type="button"
                  className="btn-secondary small"
                  onClick={handleBrowserDownloadApk}
                  style={{ marginLeft: 'auto' }}
                >
                  <Download size={13} /> 改用浏览器下载
                </button>
              </div>
            )}

            {!isAndroidApp && panelUpgradedReady && (
              <div className="probe-banner ok panel-ready-banner">
                <CheckCircle2 size={15} />
                <span>
                  {activeProfile.isDemo
                    ? '演示更新流程已完成！连接真实 Mihomo 即可热更新本地 UI'
                    : '最新面板已下载解压完毕，点击刷新页面即可加载新版！'}
                </span>
                {!activeProfile.isDemo && (
                  <button
                    type="button"
                    className="btn-primary small"
                    onClick={handleHardReload}
                    style={{ marginLeft: 'auto' }}
                  >
                    <RefreshCw size={13} /> 立即刷新
                  </button>
                )}
              </div>
            )}

            <div className="panel-update-actions">
              {isAndroidApp ? (
                <>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleUpdateApp}
                    disabled={isAppDownloading || checkingPanel}
                  >
                    <Download size={15} className={isAppDownloading ? 'spin-icon' : ''} />
                    <span>
                      {isAppDownloading
                        ? `正在下载 APK (${appUpdateProgress?.progress ?? 0}%)`
                        : checkingPanel
                        ? '正在检测新版本...'
                        : remotePanelInfo?.hasUpdate && remotePanelInfo.tag
                        ? `立即更新 APP (${remotePanelInfo.tag})`
                        : '立即更新 APP'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void handleCheckPanelUpdate(false)}
                    disabled={checkingPanel || isAppDownloading}
                  >
                    <RefreshCw size={14} className={checkingPanel ? 'spin-icon' : ''} />
                    <span>{checkingPanel ? '检测中...' : '检查 APP 更新'}</span>
                  </button>

                  {remotePanelInfo?.apkUrl && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={handleBrowserDownloadApk}
                    >
                      <ExternalLink size={14} /> 浏览器下载 APK
                    </button>
                  )}

                  <a
                    href={remotePanelInfo?.htmlUrl || `https://github.com/${PANEL_REPO}/releases`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary"
                    style={{ textDecoration: 'none' }}
                    onClick={(e) => {
                      e.preventDefault();
                      openExternalUrl(
                        remotePanelInfo?.htmlUrl || `https://github.com/${PANEL_REPO}/releases`
                      );
                    }}
                  >
                    <ExternalLink size={14} /> GitHub Releases
                  </a>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleUpgradeUI}
                    disabled={upgradingPanel}
                  >
                    <CloudDownload size={15} className={upgradingPanel ? 'spin-icon' : ''} />
                    <span>{upgradingPanel ? '正在拉取最新面板...' : '立即更新面板'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void handleCheckPanelUpdate(false)}
                    disabled={checkingPanel}
                  >
                    <RefreshCw size={14} className={checkingPanel ? 'spin-icon' : ''} />
                    <span>{checkingPanel ? '检测中...' : '检查版本'}</span>
                  </button>

                  <button type="button" className="btn-secondary" onClick={handleCopyExternalUiConfig}>
                    <Copy size={14} /> 复制拉取配置
                  </button>

                  <a
                    href={`https://github.com/${PANEL_REPO}/releases`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} /> GitHub Releases
                  </a>
                </>
              )}
            </div>
          </section>
        </div>

        {/* 右栏：二次元美学工坊（六大主题 + 壁纸与玻璃定制） */}
        <div className="config-col">
          <section className="panel-card glass-card">
            <div className="panel-card-header">
              <div className="panel-title-wrap">
                <Palette size={18} className="accent-pink-icon" />
                <div>
                  <h2>二次元美学工坊 ✨（6 套精选主题）</h2>
                  <p>切换氛围世界线、自定义二次元壁纸与本命看板娘</p>
                </div>
              </div>
              <button type="button" className="text-link-btn" onClick={resetSettings}>
                恢复默认
              </button>
            </div>

            {/* 六套二次元预设主题 */}
            <div className="theme-preset-grid">
              {THEME_PRESETS.map((preset) => {
                const active = settings.theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`theme-card ${active ? 'active' : ''}`}
                    onClick={() => {
                      updateSettings({ theme: preset.id });
                      speakMascot(`世界线切换为【${preset.name}】！感觉焕然一新呢~ ✨`, 'excited');
                    }}
                  >
                    <div className="theme-preview" style={{ background: preset.previewBg }}>
                      <div className="theme-swatches">
                        {preset.swatches.map((hex) => (
                          <span key={hex} style={{ backgroundColor: hex }} />
                        ))}
                      </div>
                    </div>
                    <div className="theme-card-name">{preset.name}</div>
                    <div className="theme-card-sub">{preset.subtitle}</div>
                  </button>
                );
              })}
            </div>

            {/* 玻璃拟态与特效微调 */}
            <div className="setting-list" style={{ marginTop: 18 }}>
              <div className="setting-row">
                <div>
                  <div className="setting-title">面板二次元字体</div>
                  <div className="setting-desc">柔和温润的中文字体，彻底告别系统黑体生硬感</div>
                </div>
                <select
                  className="anime-select"
                  value={settings.fontPreset || 'wenkai'}
                  onChange={(e) => {
                    updateSettings({ fontPreset: e.target.value as FontPreset });
                    speakMascot('字体已经换好啦，现在看起来柔和多了呢~ ✨', 'happy');
                  }}
                >
                  {FONT_PRESETS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              {settings.fontPreset === 'custom' && (
                <div className="custom-core-box">
                  <div className="form-field">
                    <label>字体名称 (font-family，填系统已装字体名或 CSS 声明字体名)</label>
                    <input
                      type="text"
                      value={settings.customFontName || ''}
                      onChange={(e) => updateSettings({ customFontName: e.target.value })}
                      placeholder="例如：HarmonyOS Sans SC / PingFang SC / ChillRound"
                    />
                  </div>

                  <div className="form-field">
                    <label>在线字体 CSS 或字体直链（可选，支持 .css / .woff2 / .ttf）</label>
                    <input
                      type="text"
                      value={settings.customFontCssUrl || ''}
                      onChange={(e) => updateSettings({ customFontCssUrl: e.target.value })}
                      placeholder="https://cdn.jsdelivr.net/npm/.../result.css 或 .woff2 直链"
                    />
                  </div>

                  <input
                    ref={fontInputRef}
                    type="file"
                    accept=".woff2,.woff,.ttf,.otf"
                    style={{ display: 'none' }}
                    onChange={handleFontUpload}
                  />

                  <div className="custom-media-actions">
                    <button
                      type="button"
                      className="btn-secondary small"
                      onClick={() => fontInputRef.current?.click()}
                    >
                      <Upload size={13} /> 上传本地字体 (.woff2 / .ttf)
                    </button>
                    {(settings.customFontDataUrl ||
                      settings.customFontCssUrl ||
                      settings.customFontName) && (
                      <button
                        type="button"
                        className="icon-btn danger-ghost small"
                        onClick={() =>
                          updateSettings({
                            customFontName: '',
                            customFontCssUrl: '',
                            customFontDataUrl: '',
                          })
                        }
                        title="清空自定义字体配置"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="font-preview-bar">
                    <span>字体实时预览：</span>
                    <strong>星穹观测站 · KiraHomo 28.4 ms ✨</strong>
                  </div>
                </div>
              )}

              <div className="form-field">
                <label>毛玻璃卡片不透明度：{Math.round(settings.glassOpacity * 100)}%</label>
                <input
                  type="range"
                  min={0.35}
                  max={0.92}
                  step={0.03}
                  value={settings.glassOpacity}
                  onChange={(e) => updateSettings({ glassOpacity: Number(e.target.value) })}
                />
              </div>

              <div className="form-field">
                <label>卡片背景高斯模糊：{settings.backgroundBlur} px</label>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={settings.backgroundBlur}
                  onChange={(e) => updateSettings({ backgroundBlur: Number(e.target.value) })}
                />
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">主题专属二次元粒子特效</div>
                  <div className="setting-desc">随主题自动切换樱花 / 星尘 / 气泡音符 / 竹叶 / 霓虹菱晶</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={settings.showParticles}
                    onChange={(e) => updateSettings({ showParticles: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">手机端左右滑动切换页面</div>
                  <div className="setting-desc">在手机屏幕左右轻滑即可切换导航页，自动避让滑块与拓扑图拖动</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={settings.swipeNavEnabled ?? true}
                    onChange={(e) => updateSettings({ swipeNavEnabled: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">显示右下角 Live2D 看板娘</div>
                  <div className="setting-desc">关闭后可在设置中随时重新唤出</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={settings.showMascot}
                    onChange={(e) => updateSettings({ showMascot: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label>指挥官名称（自定义称呼）</label>
                  <input
                    type="text"
                    value={settings.commanderName ?? '指挥官'}
                    onChange={(e) => updateSettings({ commanderName: e.target.value })}
                    placeholder="指挥官（留空则显示默认）"
                    maxLength={24}
                  />
                </div>
                <div className="form-field">
                  <label>看板娘昵称</label>
                  <input
                    type="text"
                    value={settings.mascotName}
                    onChange={(e) => updateSettings({ mascotName: e.target.value })}
                    placeholder="Kira · 星穹导航员"
                    maxLength={32}
                  />
                </div>
              </div>

              {/* 自定义壁纸 & 看板娘上传 */}
              <div className="custom-media-grid">
                <div className="custom-media-box">
                  <div className="custom-media-title">
                    <ImageIcon size={15} /> 自定义背景壁纸
                  </div>
                  <p>支持本地二次元插画上传，优先级高于预设壁纸</p>
                  <input
                    ref={wallpaperInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageUpload(e, 'customWallpaper', '背景壁纸')}
                  />
                  <div className="custom-media-actions">
                    <button
                      type="button"
                      className="btn-secondary small"
                      onClick={() => wallpaperInputRef.current?.click()}
                    >
                      <Upload size={13} /> 上传图片
                    </button>
                    {settings.customWallpaper && (
                      <button
                        type="button"
                        className="icon-btn danger-ghost small"
                        onClick={() => updateSettings({ customWallpaper: '' })}
                        title="清除自定义壁纸"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="custom-media-box">
                  <div className="custom-media-title">
                    <UserCircle2 size={15} /> 自定义 2.5D 立绘头像
                  </div>
                  <p>换上你的本命角色头像（2.5D 视差模式与欢迎横幅生效）</p>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageUpload(e, 'customAvatar', '看板娘头像')}
                  />
                  <div className="custom-media-actions">
                    <button
                      type="button"
                      className="btn-secondary small"
                      onClick={() => avatarInputRef.current?.click()}
                    >
                      <Upload size={13} /> 上传头像
                    </button>
                    {settings.customAvatar && (
                      <button
                        type="button"
                        className="icon-btn danger-ghost small"
                        onClick={() => updateSettings({ customAvatar: '' })}
                        title="恢复默认 Kira 头像"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
