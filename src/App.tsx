import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CloudDownload,
  GitBranch,
  Globe2,
  LayoutDashboard,
  Network,
  Palette,
  Server,
  Sliders,
  Sparkles,
  Terminal,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { BackendModal } from './components/BackendModal';
import { MascotCompanion } from './components/MascotCompanion';
import { SakuraParticles } from './components/SakuraParticles';
import { ToastStack } from './components/ToastStack';
import { MihomoProvider, useMihomo } from './context/MihomoContext';
import { ConfigPage } from './pages/ConfigPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { LogsPage } from './pages/LogsPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProxiesPage } from './pages/ProxiesPage';
import { RulesPage } from './pages/RulesPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { TopologyPage } from './pages/TopologyPage';
import type { NavTab, ThemeId } from './types/mihomo';
import {
  compareSemver,
  fetchLatestAppRelease,
  getInstalledAppVersion,
  isKiraAndroidApp,
} from './utils/appBridge';
import { formatCoreDisplayLabel, formatSpeed, isRealSubscriptionProvider } from './utils/format';

const APP_UPDATE_REPO = 'RachelGardnerr/kirahomo';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  en: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  { id: 'overview', label: '星穹概览', shortLabel: '概览', en: 'OVERVIEW', icon: LayoutDashboard },
  { id: 'proxies', label: '代理节点', shortLabel: '节点', en: 'PROXIES', icon: Globe2 },
  { id: 'topology', label: '星轨拓扑', shortLabel: '拓扑', en: 'TOPOLOGY', icon: GitBranch },
  { id: 'subscriptions', label: '订阅管理', shortLabel: '订阅', en: 'SUBSCRIPTIONS', icon: CloudDownload },
  { id: 'connections', label: '活跃连接', shortLabel: '连接', en: 'CONNS', icon: Network },
  { id: 'rules', label: '分流规则', shortLabel: '规则', en: 'RULES', icon: BookOpen },
  { id: 'logs', label: '实时日志', shortLabel: '日志', en: 'LOGS', icon: Terminal },
  { id: 'config', label: '内核与主题', shortLabel: '设置', en: 'SETTINGS', icon: Sliders },
];

const THEME_META: Record<ThemeId, { short: string; title: string; wallpaper: string }> = {
  starlight: { short: '星夜', title: '🌌 星夜观测站', wallpaper: './assets/bg-starlight.jpg' },
  sakura: { short: '樱花', title: '🌸 樱花晴空', wallpaper: './assets/bg-sakura.svg' },
  'cyber-berry': { short: '甜莓', title: '🍓 电波甜莓', wallpaper: './assets/bg-starlight.jpg' },
  'miku-breeze': { short: '蔚蓝', title: '🩵 蔚蓝海风', wallpaper: './assets/bg-miku.svg' },
  'sunset-vermilion': { short: '黄昏', title: '🌅 黄昏恋歌', wallpaper: './assets/bg-sunset.svg' },
  'matcha-kyoto': { short: '抹茶', title: '🍵 抹茶和风', wallpaper: './assets/bg-matcha.svg' },
};

const THEME_CYCLE: ThemeId[] = [
  'starlight',
  'sakura',
  'miku-breeze',
  'sunset-vermilion',
  'matcha-kyoto',
  'cyber-berry',
];

// 判断触摸起点是否在滑块、输入框、SVG 拓扑图或横向滚动容器内，避免误触发切页
// 注意：SVG 内部元素属于 SVGElement 而非 HTMLElement，必须使用 Element 判断
function shouldIgnoreSwipeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (
    target.closest(
      'input, select, textarea, .topology-page, .topology-canvas-card, .topology-svg-scroll, .table-scroll, .mobile-bottom-nav, .modal-panel, #oml2d-stage, [data-no-swipe="true"]'
    )
  ) {
    return true;
  }
  return false;
}

const PanelShell: React.FC = () => {
  const {
    activeProfile,
    connectionStatus,
    connectionError,
    version,
    traffic,
    connections,
    proxyProviders,
    rules,
    settings,
    isSpeaking,
    updateSettings,
    notify,
    speakMascot,
  } = useMihomo();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [backendModalOpen, setBackendModalOpen] = useState(false);
  const [slideDir, setSlideDir] = useState<'none' | 'left' | 'right'>('none');
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [swipeHint, setSwipeHint] = useState<{ dir: 'prev' | 'next'; label: string } | null>(null);

  const mobileNavRefs = useRef<Partial<Record<NavTab, HTMLButtonElement | null>>>({});
  const appUpdateNotifiedRef = useRef(false);
  const touchRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    locked: 'none' | 'horizontal' | 'vertical';
  }>({ active: false, startX: 0, startY: 0, locked: 'none' });

  // Android APP 启动后静默检测一次新版本，若有新版 APK 则轻量提醒前往「设置」更新 APP
  useEffect(() => {
    if (!isKiraAndroidApp() || appUpdateNotifiedRef.current) return;
    appUpdateNotifiedRef.current = true;
    const fallbackVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.5.1';
    const installedVer = getInstalledAppVersion(fallbackVersion);
    const timer = window.setTimeout(() => {
      fetchLatestAppRelease(APP_UPDATE_REPO)
        .then((rel) => {
          if (rel.apkUrl && compareSemver(rel.tag, installedVer) > 0) {
            notify(
              `检测到新版 KiraHomo APP (${rel.tag})，请前往「内核与主题 → 更新 APP」一键升级 ✨`,
              'info'
            );
          }
        })
        .catch(() => {
          // 静默检测失败不打扰用户
        });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [notify]);

  const realSubsCount = Object.values(proxyProviders).filter((p) =>
    isRealSubscriptionProvider(p)
  ).length;

  const navigateTo = useCallback(
    (nextTab: NavTab, forcedDir?: 'left' | 'right') => {
      if (nextTab === activeTab) return;
      const curIdx = NAV_ITEMS.findIndex((n) => n.id === activeTab);
      const nextIdx = NAV_ITEMS.findIndex((n) => n.id === nextTab);
      const dir = forcedDir || (nextIdx > curIdx ? 'left' : 'right');
      setSlideDir(dir);
      setActiveTab(nextTab);
      if (window.innerWidth <= 920) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeTab]
  );

  // 动态加载用户自定义字体（支持本地上传的 woff2/ttf/otf、字体文件直链或 WebFont CSS 样式表）
  useEffect(() => {
    const linkId = 'kirahomo-custom-font-css';
    const existingLink = document.getElementById(linkId);
    if (existingLink) existingLink.remove();

    if (settings.fontPreset !== 'custom') return;

    const url = (settings.customFontCssUrl || '').trim();
    const dataUrl = (settings.customFontDataUrl || '').trim();
    const isDirectFontUrl = /\.(woff2?|ttf|otf)(\?.*)?$/i.test(url);

    // 1. 若填写了 WebFont CSS 样式表 URL（如 Google Fonts / 中文网字计划 result.css）
    if (url && !isDirectFontUrl) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = url;
      document.head.appendChild(link);
    }

    // 2. 若上传了本地字体或填写了 .woff2/.ttf/.otf 字体文件直链，通过 FontFace 动态注册
    const fontBinarySource = dataUrl || (isDirectFontUrl ? url : '');
    let loadedFace: FontFace | null = null;
    if (fontBinarySource && typeof FontFace !== 'undefined') {
      try {
        const face = new FontFace('KiraCustomFont', `url("${fontBinarySource}")`);
        face
          .load()
          .then((f) => {
            loadedFace = f;
            document.fonts.add(f);
          })
          .catch(() => {
            // 忽略无效字体链接错误
          });
      } catch {
        // ignore
      }
    }

    return () => {
      const linkEl = document.getElementById(linkId);
      if (linkEl) linkEl.remove();
      if (loadedFace) {
        try {
          document.fonts.delete(loadedFace);
        } catch {
          // ignore
        }
      }
    };
  }, [settings.fontPreset, settings.customFontCssUrl, settings.customFontDataUrl]);

  // 切换页面时让手机端底部导航自动将当前激活按钮平滑滚动至居中
  useEffect(() => {
    const btn = mobileNavRefs.current[activeTab];
    if (btn && window.innerWidth <= 920) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeTab]);

  // 手机端左右滑动切页手势监听
  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (!(settings.swipeNavEnabled ?? true)) return;
    // 拓扑图页面需要自由左右滑动与缩放浏览，禁止触发页面左右切页手势
    if (activeTab === 'topology') return;
    if (window.innerWidth > 920 || e.touches.length !== 1) return;
    if (shouldIgnoreSwipeTarget(e.target)) return;

    touchRef.current = {
      active: true,
      startX: e.touches[0].clientX,
      startY: e.touches[0].clientY,
      locked: 'none',
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const state = touchRef.current;
    if (!state.active || e.touches.length !== 1) return;

    const dx = e.touches[0].clientX - state.startX;
    const dy = e.touches[0].clientY - state.startY;

    if (state.locked === 'none') {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      // 只有明显横向滑动才锁定为切页手势，确保上下阅读流畅无误触
      if (Math.abs(dx) > Math.abs(dy) * 1.35) {
        state.locked = 'horizontal';
      } else {
        state.locked = 'vertical';
        state.active = false;
        return;
      }
    }

    if (state.locked === 'horizontal') {
      const curIdx = NAV_ITEMS.findIndex((n) => n.id === activeTab);
      const canPrev = curIdx > 0;
      const canNext = curIdx < NAV_ITEMS.length - 1;

      if ((dx > 0 && !canPrev) || (dx < 0 && !canNext)) {
        // 到达首尾边界时给极轻的弹性阻尼
        setSwipeOffset(Math.max(-14, Math.min(14, dx * 0.14)));
        setSwipeHint(null);
        return;
      }

      const damped = Math.max(-42, Math.min(42, dx * 0.32));
      setSwipeOffset(damped);

      if (Math.abs(dx) >= 34) {
        if (dx < 0 && canNext) {
          setSwipeHint({ dir: 'next', label: NAV_ITEMS[curIdx + 1].label });
        } else if (dx > 0 && canPrev) {
          setSwipeHint({ dir: 'prev', label: NAV_ITEMS[curIdx - 1].label });
        }
      } else {
        setSwipeHint(null);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const state = touchRef.current;
    if (!state.active) return;

    const endX = e.changedTouches[0]?.clientX ?? state.startX;
    const dx = endX - state.startX;
    const wasHorizontal = state.locked === 'horizontal';

    touchRef.current = { active: false, startX: 0, startY: 0, locked: 'none' };
    setSwipeOffset(0);
    setSwipeHint(null);

    if (!wasHorizontal || Math.abs(dx) < 56) return;

    const curIdx = NAV_ITEMS.findIndex((n) => n.id === activeTab);
    if (dx < -56 && curIdx < NAV_ITEMS.length - 1) {
      navigateTo(NAV_ITEMS[curIdx + 1].id, 'left');
    } else if (dx > 56 && curIdx > 0) {
      navigateTo(NAV_ITEMS[curIdx - 1].id, 'right');
    }
  };

  const themeInfo = THEME_META[settings.theme] || THEME_META.starlight;
  const wallpaperUrl = settings.customWallpaper || themeInfo.wallpaper;

  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(settings.theme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    updateSettings({ theme: next });
    speakMascot(`已切换为【${THEME_META[next].title}】次元皮肤~ ✨`, 'excited');
  };

  const toggleVoiceQuick = () => {
    const next = !settings.voiceEnabled;
    updateSettings({ voiceEnabled: next });
    if (next) {
      speakMascot('语音播报已就绪！接下来由我为你实时播报星轨动态哦~ ✨', 'excited', true);
    }
  };

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const customFontStack = (() => {
    if (settings.fontPreset !== 'custom') return undefined;
    const parts: string[] = [];
    if (
      settings.customFontDataUrl ||
      /\.(woff2?|ttf|otf)(\?.*)?$/i.test((settings.customFontCssUrl || '').trim())
    ) {
      parts.push('"KiraCustomFont"');
    }
    if (settings.customFontName?.trim()) {
      const safeName = settings.customFontName.trim().replace(/"/g, '');
      parts.push(`"${safeName}"`);
    }
    parts.push('"Quicksand"', '"LXGW WenKai Screen"', 'sans-serif');
    return parts.join(', ');
  })();

  const shellStyle = {
    '--glass-alpha': String(settings.glassOpacity),
    '--glass-blur': `${settings.backgroundBlur}px`,
    ...(customFontStack ? { '--font-sans': customFontStack } : {}),
  } as React.CSSProperties;

  return (
    <div
      className={`anime-shell theme-${settings.theme} font-${settings.fontPreset || 'wenkai'}`}
      style={shellStyle}
    >
      {/* 二次元动态壁纸底层 + 色彩氛围遮罩 */}
      <div
        className="wallpaper-layer"
        style={{ backgroundImage: `url("${wallpaperUrl}")` }}
        aria-hidden="true"
      />
      <div className="wallpaper-vignette" aria-hidden="true" />

      {/* 主题专属粒子特效层（樱花 / 星尘 / 气泡音符 / 竹叶 / 霓虹菱晶） */}
      <SakuraParticles theme={settings.theme} enabled={settings.showParticles} />

      <div className="app-layout">
        {/* 左侧玻璃拟态侧边栏 */}
        <aside className="sidebar glass-card">
          <div className="brand-block">
            <div className="brand-emblem">
              <img src="./favicon.svg" alt="KiraHomo" />
            </div>
            <div>
              <div className="brand-title">
                Kira<span>Homo</span>
              </div>
              <div className="brand-sub mono">MIHOMO ANIME UI</div>
            </div>
          </div>

          <nav className="sidebar-nav" aria-label="主导航">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const badge =
                item.id === 'subscriptions' && realSubsCount > 0
                  ? realSubsCount
                  : item.id === 'connections'
                  ? connections.length
                  : item.id === 'rules' && rules.length > 0
                  ? rules.length
                  : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => navigateTo(item.id)}
                >
                  <span className="nav-icon">
                    <Icon size={18} />
                  </span>
                  <span className="nav-labels">
                    <span className="nav-label-cn">{item.label}</span>
                    <span className="nav-label-en mono">{item.en}</span>
                  </span>
                  {badge !== null && <span className="nav-badge mono">{badge}</span>}
                </button>
              );
            })}
          </nav>

          {/* 侧边栏底部实时迷你速度卡 */}
          <div className="sidebar-footer">
            <div className="mini-speed-box">
              <div className="mini-speed-title">
                <Activity size={13} /> 实时速率
              </div>
              <div className="mini-speed-row down mono">
                <ArrowDown size={13} />
                <span>{formatSpeed(traffic.down)}</span>
              </div>
              <div className="mini-speed-row up mono">
                <ArrowUp size={13} />
                <span>{formatSpeed(traffic.up)}</span>
              </div>
            </div>

            <button
              type="button"
              className="backend-switch-card"
              onClick={() => setBackendModalOpen(true)}
            >
              <span
                className={`status-orb ${
                  connectionStatus === 'connected'
                    ? 'online'
                    : connectionStatus === 'connecting'
                    ? 'connecting'
                    : 'offline'
                }`}
              />
              <div className="backend-switch-info">
                <div className="backend-switch-name truncate">
                  {formatCoreDisplayLabel(activeProfile, version)}
                </div>
                <div className="backend-switch-ver mono">
                  {activeProfile.isDemo
                    ? 'Demo Engine'
                    : connectionStatus === 'connected'
                    ? `${activeProfile.host}:${activeProfile.port}`
                    : connectionStatus === 'error'
                    ? '未连接'
                    : '连接中...'}
                </div>
              </div>
              <Server size={15} />
            </button>
          </div>
        </aside>

        {/* 右侧主视图区域 */}
        <div className="main-column">
          {/* 顶部悬浮状态栏 */}
          <header className="topbar glass-card">
            <div className="topbar-left">
              <div className="page-heading-group">
                <span className="page-star">✦</span>
                <div>
                  <h2 className="topbar-title">{currentNavMeta.label}</h2>
                  <span className="topbar-sub mono">STARLIGHT CONTROL DECK · {currentNavMeta.en}</span>
                </div>
              </div>
            </div>

            <div className="topbar-right">
              <div className="topbar-live-speeds mono">
                <span className="speed-pill down">↓ {formatSpeed(traffic.down)}</span>
                <span className="speed-pill up">↑ {formatSpeed(traffic.up)}</span>
              </div>

              <button
                type="button"
                className={`chip-btn ${settings.voiceEnabled ? 'active' : ''} ${
                  isSpeaking ? 'voice-pulsing' : ''
                }`}
                onClick={toggleVoiceQuick}
                title={settings.voiceEnabled ? '关闭看板娘语音播报' : '开启看板娘语音播报'}
              >
                {settings.voiceEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                <span className="hide-sm">{settings.voiceEnabled ? '语音开' : '静音'}</span>
              </button>

              <button
                type="button"
                className="chip-btn"
                onClick={cycleTheme}
                title="一键轮换 6 套二次元主题皮肤"
              >
                <Palette size={15} />
                <span className="hide-sm">{themeInfo.short}</span>
              </button>

              <button
                type="button"
                className="btn-primary small"
                onClick={() => setBackendModalOpen(true)}
              >
                <Sparkles size={14} />
                <span>{activeProfile.isDemo ? '连接真实后端' : '切换后端'}</span>
              </button>
            </div>
          </header>

          {/* 断线警告横幅 */}
          {connectionStatus === 'error' && (
            <div className="error-banner glass-card">
              <WifiOff size={18} />
              <div className="error-banner-text">
                <strong>无法连接到 Mihomo 后端 ({activeProfile.host}:{activeProfile.port})</strong>
                <span>{connectionError || '请确认 Mihomo 已启动并配置了 external-controller 与 CORS 允许'}</span>
              </div>
              <button
                type="button"
                className="btn-secondary small"
                onClick={() => setBackendModalOpen(true)}
              >
                检查后端设置
              </button>
            </div>
          )}

          {/* 页面内容容器（支持手机端左右滑动切页与平滑方向转场） */}
          <main
            className="main-content"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
          >
            <div
              key={activeTab}
              className={`page-swipe-stage ${
                slideDir === 'left'
                  ? 'slide-in-left'
                  : slideDir === 'right'
                  ? 'slide-in-right'
                  : ''
              }`}
              style={
                swipeOffset !== 0
                  ? { transform: `translate3d(${swipeOffset}px, 0, 0)`, transition: 'none' }
                  : undefined
              }
            >
              {activeTab === 'overview' && <OverviewPage onNavigate={navigateTo} />}
              {activeTab === 'proxies' && <ProxiesPage onNavigate={navigateTo} />}
              {activeTab === 'topology' && <TopologyPage />}
              {activeTab === 'subscriptions' && <SubscriptionsPage />}
              {activeTab === 'connections' && <ConnectionsPage />}
              {activeTab === 'rules' && <RulesPage />}
              {activeTab === 'logs' && <LogsPage />}
              {activeTab === 'config' && <ConfigPage />}
            </div>
          </main>
        </div>
      </div>

      {/* 手机端滑动切页方向浮标提示 */}
      {swipeHint && (
        <div className={`swipe-hint-pill glass-card ${swipeHint.dir}`}>
          {swipeHint.dir === 'prev' ? `← ${swipeHint.label}` : `${swipeHint.label} →`}
        </div>
      )}

      {/* 移动端底部导航栏（支持 8 项顺滑横向滚动、安全区适配与切页自动居中） */}
      <nav className="mobile-bottom-nav glass-card" aria-label="移动端导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(el) => {
                mobileNavRefs.current[item.id] = el;
              }}
              type="button"
              className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => navigateTo(item.id)}
            >
              <Icon size={17} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* 双擎看板娘浮动组件、Toast 与后端管理弹窗 */}
      <MascotCompanion />
      <ToastStack />
      <BackendModal open={backendModalOpen} onClose={() => setBackendModalOpen(false)} />
    </div>
  );
};

export default function App() {
  return (
    <MihomoProvider>
      <PanelShell />
    </MihomoProvider>
  );
}
