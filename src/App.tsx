import React, { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CloudDownload,
  Globe2,
  LayoutDashboard,
  Moon,
  Network,
  Palette,
  Server,
  Sliders,
  Sparkles,
  Sun,
  Terminal,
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
import type { NavTab, ThemeId } from './types/mihomo';
import { formatSpeed, isRealSubscriptionProvider } from './utils/format';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  en: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  { id: 'overview', label: '星穹概览', shortLabel: '概览', en: 'OVERVIEW', icon: LayoutDashboard },
  { id: 'proxies', label: '代理节点', shortLabel: '节点', en: 'PROXIES', icon: Globe2 },
  { id: 'subscriptions', label: '订阅管理', shortLabel: '订阅', en: 'SUBSCRIPTIONS', icon: CloudDownload },
  { id: 'connections', label: '活跃连接', shortLabel: '连接', en: 'CONNS', icon: Network },
  { id: 'rules', label: '分流规则', shortLabel: '规则', en: 'RULES', icon: BookOpen },
  { id: 'logs', label: '实时日志', shortLabel: '日志', en: 'LOGS', icon: Terminal },
  { id: 'config', label: '内核与主题', shortLabel: '设置', en: 'SETTINGS', icon: Sliders },
];

const THEME_CYCLE: ThemeId[] = ['starlight', 'sakura', 'cyber-berry'];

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
    updateSettings,
    speakMascot,
  } = useMihomo();

  const realSubsCount = Object.values(proxyProviders).filter((p) =>
    isRealSubscriptionProvider(p)
  ).length;

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [backendModalOpen, setBackendModalOpen] = useState(false);

  const wallpaperUrl =
    settings.customWallpaper ||
    (settings.theme === 'sakura' ? './assets/bg-sakura.svg' : './assets/bg-starlight.jpg');

  const cycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(settings.theme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    updateSettings({ theme: next });
    const names: Record<ThemeId, string> = {
      starlight: '🌌 星夜观测站',
      sakura: '🌸 樱花晴空',
      'cyber-berry': '🍓 电波甜莓',
    };
    speakMascot(`已一键切换为【${names[next]}】次元皮肤~ ✨`, 'excited');
  };

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const shellStyle = {
    '--glass-alpha': String(settings.glassOpacity),
    '--glass-blur': `${settings.backgroundBlur}px`,
  } as React.CSSProperties;

  return (
    <div className={`anime-shell theme-${settings.theme}`} style={shellStyle}>
      {/* 二次元动态壁纸底层 + 色彩氛围遮罩 */}
      <div
        className="wallpaper-layer"
        style={{ backgroundImage: `url("${wallpaperUrl}")` }}
        aria-hidden="true"
      />
      <div className="wallpaper-vignette" aria-hidden="true" />

      {/* 飘落樱花 & 闪烁星尘特效层 */}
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
                  onClick={() => setActiveTab(item.id)}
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
                <div className="backend-switch-name truncate">{activeProfile.name}</div>
                <div className="backend-switch-ver mono">
                  {version?.version || (connectionStatus === 'error' ? '未连接' : '连接中...')}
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
                className="chip-btn"
                onClick={cycleTheme}
                title="一键切换二次元主题皮肤"
              >
                {settings.theme === 'sakura' ? (
                  <Sun size={15} />
                ) : settings.theme === 'starlight' ? (
                  <Moon size={15} />
                ) : (
                  <Palette size={15} />
                )}
                <span className="hide-sm">
                  {settings.theme === 'starlight'
                    ? '星夜'
                    : settings.theme === 'sakura'
                    ? '樱花'
                    : '甜莓'}
                </span>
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

          {/* 页面内容容器 */}
          <main className="main-content">
            {activeTab === 'overview' && <OverviewPage onNavigate={setActiveTab} />}
            {activeTab === 'proxies' && <ProxiesPage onNavigate={setActiveTab} />}
            {activeTab === 'subscriptions' && <SubscriptionsPage />}
            {activeTab === 'connections' && <ConnectionsPage />}
            {activeTab === 'rules' && <RulesPage />}
            {activeTab === 'logs' && <LogsPage />}
            {activeTab === 'config' && <ConfigPage />}
          </main>
        </div>
      </div>

      {/* 移动端底部导航栏 */}
      <nav className="mobile-bottom-nav glass-card" aria-label="移动端导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={17} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* 看板娘浮动组件、Toast 与后端管理弹窗 */}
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
