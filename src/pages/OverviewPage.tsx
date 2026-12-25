import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Flame,
  Globe2,
  HardDrive,
  Layers,
  Network,
  Pencil,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { TrafficChart } from '../components/TrafficChart';
import { useMihomo } from '../context/MihomoContext';
import { probeDualExitIps, type ExitIpEntry, type ExitIpResult } from '../services/exitIpProbe';
import type { NavTab, ProxyMode } from '../types/mihomo';
import { openExternalUrl } from '../utils/appBridge';
import {
  extractRegionTag,
  formatBytes,
  formatCoreDisplayLabel,
  formatExpireDate,
  formatRelativeTime,
  formatRemainingDays,
  formatSpeed,
  getCommanderName,
  getDelayLabel,
  getDelayTier,
  getGroupCurrentDelay,
  isProxyGroupType,
  isRealSubscriptionProvider,
} from '../utils/format';

interface OverviewPageProps {
  onNavigate: (tab: NavTab) => void;
}

const DEFAULT_SUBSTORE_URL = 'https://sub-store.vercel.app';

const SUBSTORE_PRESETS = [
  { label: '官方 Vercel 前端', url: 'https://sub-store.vercel.app' },
  { label: '本地 :3001', url: 'http://127.0.0.1:3001' },
  { label: '本地 :3000', url: 'http://127.0.0.1:3000' },
];

const MODE_OPTIONS: Array<{ id: ProxyMode; label: string; desc: string; emoji: string }> = [
  { id: 'rule', label: '规则分流', desc: '智能分流国内外流量', emoji: '🌸' },
  { id: 'global', label: '全局星轨', desc: '所有请求走代理节点', emoji: '🌌' },
  { id: 'direct', label: '直连清风', desc: '全部请求直接连接', emoji: '🍃' },
];

export const OverviewPage: React.FC<OverviewPageProps> = ({ onNavigate }) => {
  const {
    activeProfile,
    version,
    traffic,
    trafficHistory,
    memory,
    connections,
    uploadTotal,
    downloadTotal,
    proxies,
    proxyProviders,
    rules,
    config,
    settings,
    updateSettings,
    notify,
    switchMode,
    testGroupDelay,
    testingGroups,
    updateProxyProvider,
    reloadConfig,
    flushFakeIp,
    flushDns,
    upgradeGeo,
    closeAllConnections,
    pokeMascot,
  } = useMihomo();

  const [exitIp, setExitIp] = useState<ExitIpResult | null>(null);
  const [probingIp, setProbingIp] = useState(false);
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [editingSubStore, setEditingSubStore] = useState(false);
  const [subStoreDraft, setSubStoreDraft] = useState(settings.subStoreUrl || DEFAULT_SUBSTORE_URL);

  useEffect(() => {
    setSubStoreDraft(settings.subStoreUrl || DEFAULT_SUBSTORE_URL);
  }, [settings.subStoreUrl]);

  const refreshExitIp = useCallback(
    async (silent = false) => {
      setProbingIp(true);
      try {
        const res = await probeDualExitIps();
        setExitIp(res);
        if (!silent) {
          const ok = res.domestic.ok || res.overseas.ok;
          notify(
            ok ? '国内外出口 IP 检测完成 ✨' : '出口 IP 探测超时，请检查网络连接',
            ok ? 'success' : 'warning'
          );
        }
      } catch (err) {
        if (!silent) {
          notify(`出口 IP 检测失败: ${(err as Error).message}`, 'error');
        }
      } finally {
        setProbingIp(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    void refreshExitIp(true);
  }, [refreshExitIp]);

  const handleCopyText = async (text: string | null, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIp(text);
      notify(`已复制${label}: ${text}`, 'info');
      window.setTimeout(() => setCopiedIp((cur) => (cur === text ? null : cur)), 1600);
    } catch {
      notify(`${label}: ${text}`, 'info');
    }
  };

  const resolvedSubStoreUrl = (settings.subStoreUrl || DEFAULT_SUBSTORE_URL).trim() || DEFAULT_SUBSTORE_URL;

  const handleSaveSubStoreUrl = () => {
    const trimmed = subStoreDraft.trim() || DEFAULT_SUBSTORE_URL;
    if (!/^https?:\/\//i.test(trimmed)) {
      notify('请输入以 http:// 或 https:// 开头的 Sub-Store 地址', 'warning');
      return;
    }
    updateSettings({ subStoreUrl: trimmed });
    setEditingSubStore(false);
    notify('Sub-Store 快捷入口地址已更新 ✨', 'success');
  };

  const renderExitIpCard = (
    title: string,
    flag: string,
    badge: string,
    entry: ExitIpEntry | undefined
  ) => (
    <div className="overview-exit-box">
      <div className="overview-exit-head">
        <span className="overview-exit-title">
          <span>{flag}</span>
          <strong>{title}</strong>
        </span>
        <span className="mini-tag mono">{badge}</span>
      </div>
      {probingIp && !entry ? (
        <div className="overview-exit-muted">正在探测出口节点...</div>
      ) : entry?.ok && entry.ip ? (
        <>
          <div className="overview-exit-ip-row">
            <strong className="overview-exit-ip mono">{entry.ip}</strong>
            <button
              type="button"
              className="icon-btn small"
              onClick={() => handleCopyText(entry.ip, title)}
              title="复制 IP"
            >
              {copiedIp === entry.ip ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
          <div className="overview-exit-loc">
            <span>{entry.location || '未知归属地'}</span>
            {entry.isp && <span className="overview-exit-isp"> · {entry.isp}</span>}
          </div>
          <div className="overview-exit-foot mono">
            <span>{entry.source}</span>
            {entry.latencyMs != null && <span>{entry.latencyMs} ms</span>}
          </div>
        </>
      ) : (
        <div className="overview-exit-muted">
          {probingIp ? '探测中...' : entry?.error || '暂未获取到出口 IP'}
        </div>
      )}
    </div>
  );

  const keyGroups = useMemo(() => {
    return Object.values(proxies)
      .filter((p) => isProxyGroupType(p.type) && p.name !== 'GLOBAL' && !p.hidden)
      .slice(0, 4);
  }, [proxies]);

  const providersList = useMemo(
    () =>
      Object.values(proxyProviders)
        .filter((p) => isRealSubscriptionProvider(p))
        .sort((a, b) => {
          const aHas = (a.subscriptionInfo?.Total ?? 0) > 0 ? 1 : 0;
          const bHas = (b.subscriptionInfo?.Total ?? 0) > 0 ? 1 : 0;
          if (aHas !== bHas) return bHas - aHas;
          return a.name.localeCompare(b.name, 'zh-CN');
        }),
    [proxyProviders]
  );
  const avatarSrc = settings.customAvatar || './assets/kira-mascot.jpg';
  const commanderName = getCommanderName(settings.commanderName);
  const currentMode = config?.mode || 'rule';
  const memoryRatio = memory.oslimit > 0 ? Math.min(100, (memory.inuse / memory.oslimit) * 100) : 14;

  return (
    <div className="page-stack">
      {/* 二次元欢迎横幅 */}
      <section className="hero-banner glass-card">
        <div className="hero-left">
          <div className="hero-avatar-frame" onClick={pokeMascot} title="点我和看板娘互动~">
            <img src={avatarSrc} alt={settings.mascotName} className="hero-avatar-base" />
            {!settings.customAvatar && (
              <img
                src="./assets/kira-shy.jpg"
                alt=""
                aria-hidden="true"
                className="hero-avatar-hover"
              />
            )}
            <span className="hero-avatar-glow" />
          </div>
          <div className="hero-info">
            <div className="hero-badges">
              <span className="pill-badge pink">
                <Sparkles size={12} /> KiraHomo OS
              </span>
              <span className="pill-badge cyan mono">
                {version?.version || 'Mihomo Core'}
              </span>
              {activeProfile.isDemo && <span className="pill-badge purple">演示体验空间</span>}
            </div>
            <h1 className="hero-title">
              星穹观测站已就绪，<span className="gradient-text">{commanderName}</span>
            </h1>
            <p className="hero-subtitle">
              当前接入 <strong className="mono">{formatCoreDisplayLabel(activeProfile, version)}</strong> · 已加载{' '}
              <strong>{Object.keys(proxies).length}</strong> 个策略与节点、
              <strong>{rules.length}</strong> 条分流规则
            </p>
          </div>
        </div>

        <div className="hero-mode-box">
          <span className="hero-mode-label">当前结界模式</span>
          <div className="mode-segmented">
            {MODE_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mode-pill ${currentMode === m.id ? 'active' : ''}`}
                onClick={() => switchMode(m.id)}
                title={m.desc}
              >
                <span>{m.emoji}</span>
                <span>{m.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 四大实时监控指标卡 */}
      <section className="kpi-grid">
        <div className="kpi-card glass-card accent-cyan">
          <div className="kpi-head">
            <span className="kpi-label">实时下行速率</span>
            <span className="kpi-icon cyan">
              <ArrowDownCircle size={19} />
            </span>
          </div>
          <div className="kpi-value mono">{formatSpeed(traffic.down)}</div>
          <div className="kpi-foot">
            <span>累计下载</span>
            <strong className="mono">{formatBytes(downloadTotal)}</strong>
          </div>
        </div>

        <div className="kpi-card glass-card accent-pink">
          <div className="kpi-head">
            <span className="kpi-label">实时上行速率</span>
            <span className="kpi-icon pink">
              <ArrowUpCircle size={19} />
            </span>
          </div>
          <div className="kpi-value mono">{formatSpeed(traffic.up)}</div>
          <div className="kpi-foot">
            <span>累计上传</span>
            <strong className="mono">{formatBytes(uploadTotal)}</strong>
          </div>
        </div>

        <div
          className="kpi-card glass-card accent-purple clickable"
          onClick={() => onNavigate('connections')}
          title="点击查看全部活跃连接"
        >
          <div className="kpi-head">
            <span className="kpi-label">活跃星轨连接</span>
            <span className="kpi-icon purple">
              <Network size={19} />
            </span>
          </div>
          <div className="kpi-value mono">{connections.length}</div>
          <div className="kpi-foot">
            <span>总传输量</span>
            <strong className="mono">{formatBytes(uploadTotal + downloadTotal)}</strong>
          </div>
        </div>

        <div className="kpi-card glass-card accent-amber">
          <div className="kpi-head">
            <span className="kpi-label">内核内存占用</span>
            <span className="kpi-icon amber">
              <Cpu size={19} />
            </span>
          </div>
          <div className="kpi-value mono">{formatBytes(memory.inuse)}</div>
          <div className="kpi-progress-bar">
            <div className="kpi-progress-fill" style={{ width: `${Math.max(8, memoryRatio)}%` }} />
          </div>
        </div>
      </section>

      {/* 主视觉行：实时流量波形图 + 快捷通道速览 */}
      <section className="overview-main-grid">
        <div className="panel-card glass-card chart-panel">
          <div className="panel-card-header">
            <div className="panel-title-wrap">
              <Activity size={18} className="accent-cyan-icon" />
              <div>
                <h2>实时星轨流量监测</h2>
                <p>每秒捕获 Mihomo 上下行吞吐波动</p>
              </div>
            </div>
            <div className="live-pill">
              <span className="live-dot" /> LIVE
            </div>
          </div>
          <TrafficChart data={trafficHistory} height={225} />
        </div>

        <div className="panel-card glass-card quick-groups-panel">
          <div className="panel-card-header">
            <div className="panel-title-wrap">
              <Globe2 size={18} className="accent-pink-icon" />
              <div>
                <h2>主力策略通道</h2>
                <p>当前出口节点与延迟状态</p>
              </div>
            </div>
            <button type="button" className="text-link-btn" onClick={() => onNavigate('proxies')}>
              管理全部 →
            </button>
          </div>

          <div className="quick-group-list">
            {keyGroups.length === 0 ? (
              <div className="empty-inline">暂无策略组数据</div>
            ) : (
              keyGroups.map((group) => {
                const currentNodeName = group.now || '未选择';
                const delay = getGroupCurrentDelay(proxies, group, settings.latencyTestUrl);
                const tier = getDelayTier(delay);
                const region = extractRegionTag(currentNodeName);
                const isTesting = Boolean(testingGroups[group.name]);

                return (
                  <div key={group.name} className="quick-group-row">
                    <div className="quick-group-info" onClick={() => onNavigate('proxies')}>
                      <div className="quick-group-name">
                        <span>{group.name}</span>
                        <span className="mini-tag">{group.type}</span>
                      </div>
                      <div className="quick-group-now">
                        <span>{region.emoji}</span>
                        <span className="truncate">{currentNodeName}</span>
                      </div>
                    </div>
                    <div className="quick-group-right">
                      <span className={`delay-badge ${tier} mono`}>{getDelayLabel(delay)}</span>
                      <button
                        type="button"
                        className={`icon-btn small ${isTesting ? 'spinning' : ''}`}
                        onClick={() => testGroupDelay(group.name)}
                        title="测速此策略组"
                        disabled={isTesting}
                      >
                        <Zap size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* 国内外出口 IP + Sub-Store 快捷入口 */}
      <section className="overview-bottom-grid">
        <div className="panel-card glass-card">
          <div className="panel-card-header">
            <div className="panel-title-wrap">
              <Globe2 size={18} className="accent-cyan-icon" />
              <div>
                <h2>国内外出口 IP</h2>
                <p>
                  {exitIp?.viaKiraBoxDaemon
                    ? '已通过 KiraBox 守护进程并发探测直连与代理出口'
                    : '直连国内与代理海外出口实时归属探测'}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary small"
              disabled={probingIp}
              onClick={() => refreshExitIp(false)}
            >
              <RefreshCw size={13} className={probingIp ? 'spinning' : ''} />
              <span>{probingIp ? '检测中...' : '刷新检测'}</span>
            </button>
          </div>

          <div className="overview-exit-grid">
            {renderExitIpCard('国内出口 IP', '🇨🇳', '直连', exitIp?.domestic)}
            {renderExitIpCard(
              '海外出口 IP',
              '🌍',
              exitIp?.overseas.countryCode || '代理',
              exitIp?.overseas
            )}
          </div>
        </div>

        <div className="panel-card glass-card">
          <div className="panel-card-header">
            <div className="panel-title-wrap">
              <Layers size={18} className="accent-pink-icon" />
              <div>
                <h2>Sub-Store 订阅工坊</h2>
                <p>一键前往 Sub-Store 管理多机场订阅、节点筛选与覆写脚本</p>
              </div>
            </div>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => setEditingSubStore((v) => !v)}
            >
              <Pencil size={13} /> {editingSubStore ? '收起' : '自定义地址'}
            </button>
          </div>

          <div className="overview-substore-url mono" title={resolvedSubStoreUrl}>
            <span>当前入口</span>
            <strong>{resolvedSubStoreUrl}</strong>
          </div>

          {editingSubStore && (
            <div className="overview-substore-editor">
              <div className="overview-substore-input-row">
                <input
                  type="url"
                  value={subStoreDraft}
                  onChange={(e) => setSubStoreDraft(e.target.value)}
                  placeholder="https://sub-store.vercel.app 或 http://127.0.0.1:3001"
                />
                <button
                  type="button"
                  className="btn-primary small"
                  onClick={handleSaveSubStoreUrl}
                >
                  保存
                </button>
              </div>
              <div className="overview-substore-presets">
                {SUBSTORE_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    className={`chip-btn mini ${subStoreDraft.trim() === preset.url ? 'active' : ''}`}
                    onClick={() => setSubStoreDraft(preset.url)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="overview-substore-actions">
            <button
              type="button"
              className="btn-primary small"
              onClick={() => openExternalUrl(resolvedSubStoreUrl)}
            >
              <ExternalLink size={14} />
              <span>打开 Sub-Store</span>
            </button>
            <button
              type="button"
              className="btn-secondary small"
              onClick={() => handleCopyText(resolvedSubStoreUrl, 'Sub-Store 地址')}
            >
              {copiedIp === resolvedSubStoreUrl ? <Check size={14} /> : <Copy size={14} />}
              <span>复制入口链接</span>
            </button>
          </div>
        </div>
      </section>

      {/* 下半行：订阅流量卡片 + 快捷魔法操作 */}
      <section className="overview-bottom-grid">
        <div className="panel-card glass-card">
          <div className="panel-card-header">
            <div className="panel-title-wrap">
              <HardDrive size={18} className="accent-purple-icon" />
              <div>
                <h2>机场订阅 · 魔力余量</h2>
                <p>仅展示外部机场订阅（已自动过滤 Compatible 内联规则组）</p>
              </div>
            </div>
            <button
              type="button"
              className="text-link-btn"
              onClick={() => onNavigate('subscriptions')}
            >
              管理订阅 →
            </button>
          </div>

          {providersList.length === 0 ? (
            <div className="empty-inline">当前配置未检测到外部机场订阅</div>
          ) : (
            <div className="provider-cards">
              {providersList.map((prov) => {
                const sub = prov.subscriptionInfo;
                const used = (sub?.Upload || 0) + (sub?.Download || 0);
                const total = sub?.Total || 0;
                const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
                const remDays = formatRemainingDays(sub?.Expire);

                return (
                  <div key={prov.name} className="provider-card">
                    <div className="provider-head">
                      <div>
                        <div className="provider-name-row">
                          <span className="provider-name">{prov.name}</span>
                          <span className="mini-tag mono">{prov.proxies?.length || 0} 节点</span>
                          {remDays && <span className="mini-tag">{remDays}</span>}
                        </div>
                        <div className="provider-meta">
                          更新于 {formatRelativeTime(prov.updatedAt)} · 到期：
                          {formatExpireDate(sub?.Expire)}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="icon-btn small"
                        onClick={() => updateProxyProvider(prov.name)}
                        title="刷新订阅"
                      >
                        <RefreshCw size={14} />
                      </button>
                    </div>
                    {total > 0 && (
                      <>
                        <div className="provider-bar">
                          <div className="provider-bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="provider-usage mono">
                          <span>已用 {formatBytes(used)}</span>
                          <span>
                            {pct.toFixed(1)}% / {formatBytes(total)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel-card glass-card">
          <div className="panel-card-header">
            <div className="panel-title-wrap">
              <Flame size={18} className="accent-pink-icon" />
              <div>
                <h2>快捷魔法控制</h2>
                <p>一键维护 Mihomo 核心与缓存结界</p>
              </div>
            </div>
          </div>

          <div className="quick-actions-grid">
            <button type="button" className="magic-action-btn" onClick={reloadConfig}>
              <RotateCcw size={17} />
              <span>重载配置</span>
              <small>应用最新 YAML</small>
            </button>
            <button type="button" className="magic-action-btn" onClick={flushFakeIp}>
              <Sparkles size={17} />
              <span>清 Fake-IP</span>
              <small>刷新虚拟解析池</small>
            </button>
            <button type="button" className="magic-action-btn" onClick={flushDns}>
              <Database size={17} />
              <span>清 DNS 缓存</span>
              <small>重置域名记录</small>
            </button>
            <button type="button" className="magic-action-btn" onClick={upgradeGeo}>
              <Shield size={17} />
              <span>更新 GEO</span>
              <small>GeoIP / GeoSite</small>
            </button>
            <button type="button" className="magic-action-btn danger" onClick={closeAllConnections}>
              <Trash2 size={17} />
              <span>断开全连接</span>
              <small>清理 {connections.length} 个会话</small>
            </button>
            <button type="button" className="magic-action-btn" onClick={() => onNavigate('config')}>
              <Sparkles size={17} />
              <span>主题与壁纸</span>
              <small>定制你的二次元面板</small>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
