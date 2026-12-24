import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Filter,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { ProxyItem } from '../types/mihomo';
import {
  extractRegionTag,
  getDelayLabel,
  getDelayTier,
  getLatestDelay,
  isProxyGroupType,
  isRealSubscriptionProvider,
} from '../utils/format';
import type { NavTab } from '../types/mihomo';

type SortMode = 'default' | 'delay-asc' | 'name-asc';

interface ProxiesPageProps {
  onNavigate: (tab: NavTab) => void;
}

export const ProxiesPage: React.FC<ProxiesPageProps> = ({ onNavigate }) => {
  const {
    proxies,
    proxyProviders,
    testingNodes,
    testingGroups,
    settings,
    updateSettings,
    switchProxy,
    testSingleProxyDelay,
    testGroupDelay,
    updateProxyProvider,
    refreshAll,
  } = useMihomo();

  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [onlyAlive, setOnlyAlive] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const proxyGroups = useMemo(() => {
    const list = Object.values(proxies).filter(
      (item) => isProxyGroupType(item.type) && !item.hidden && Array.isArray(item.all)
    );
    // 将 GLOBAL 放最后，方便日常先看主力分流策略组
    return list.sort((a, b) => {
      if (a.name === 'GLOBAL') return 1;
      if (b.name === 'GLOBAL') return -1;
      return 0;
    });
  }, [proxies]);

  const realSubsCount = useMemo(
    () => Object.values(proxyProviders).filter((p) => isRealSubscriptionProvider(p)).length,
    [proxyProviders]
  );

  const toggleCollapse = (name: string) => {
    setCollapsed((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const setAllCollapsed = (value: boolean) => {
    const next: Record<string, boolean> = {};
    proxyGroups.forEach((g) => {
      next[g.name] = value;
    });
    setCollapsed(next);
  };

  const getFilteredMembers = (group: ProxyItem): string[] => {
    const members = group.all || [];
    const q = search.trim().toLowerCase();

    const filtered = members.filter((nodeName) => {
      const node = proxies[nodeName];
      if (q && !nodeName.toLowerCase().includes(q) && !(node?.type || '').toLowerCase().includes(q)) {
        return false;
      }
      if (onlyAlive) {
        const delay = getLatestDelay(node?.history);
        if (delay !== null && delay <= 0) return false;
      }
      return true;
    });

    if (sortMode === 'default') return filtered;

    return [...filtered].sort((a, b) => {
      if (sortMode === 'name-asc') return a.localeCompare(b, 'zh-CN');
      const da = getLatestDelay(proxies[a]?.history);
      const db = getLatestDelay(proxies[b]?.history);
      const valA = da === null || da <= 0 ? 99999 : da;
      const valB = db === null || db <= 0 ? 99999 : db;
      return valA - valB;
    });
  };

  return (
    <div className="page-stack">
      {/* 顶部工具栏 */}
      <section className="toolbar-card glass-card">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            type="text"
            placeholder="搜索星轨节点、地区或协议 (如 东京 / Hysteria2 / VLESS)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="toolbar-controls">
          <div className="select-pill">
            <Filter size={14} />
            <select value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)}>
              <option value="default">原配置顺序</option>
              <option value="delay-asc">按延迟从低到高</option>
              <option value="name-asc">按节点名称排序</option>
            </select>
          </div>

          <button
            type="button"
            className={`chip-btn ${onlyAlive ? 'active' : ''}`}
            onClick={() => setOnlyAlive((v) => !v)}
          >
            仅看可用
          </button>

          <button
            type="button"
            className={`chip-btn ${settings.compactProxyCards ? 'active' : ''}`}
            onClick={() => updateSettings({ compactProxyCards: !settings.compactProxyCards })}
            title="切换紧凑/标准节点卡片"
          >
            {settings.compactProxyCards ? <List size={14} /> : <LayoutGrid size={14} />}
            <span>{settings.compactProxyCards ? '紧凑' : '标准'}</span>
          </button>

          <button type="button" className="chip-btn" onClick={() => setAllCollapsed(false)}>
            全部展开
          </button>
          <button type="button" className="chip-btn" onClick={() => setAllCollapsed(true)}>
            全部折叠
          </button>
          {realSubsCount > 0 && (
            <button
              type="button"
              className="chip-btn active"
              onClick={() => onNavigate('subscriptions')}
            >
              <Sparkles size={13} /> 订阅管理 ({realSubsCount})
            </button>
          )}
          <button type="button" className="icon-btn" onClick={refreshAll} title="刷新节点列表">
            <RefreshCw size={15} />
          </button>
        </div>
      </section>

      {/* 策略组卡片列表 */}
      <section className="proxy-groups-stack">
        {proxyGroups.length === 0 ? (
          <div className="empty-card glass-card">
            <Sparkles size={28} />
            <h3>暂无可用代理策略组</h3>
            <p>请确认 Mihomo 后端已连接，或点击右上角切换回次元演示空间</p>
          </div>
        ) : (
          proxyGroups.map((group, idx) => {
            const isCollapsed = collapsed[group.name] ?? idx > 2;
            const members = getFilteredMembers(group);
            const isTestingGroup = Boolean(testingGroups[group.name]);
            const canSelect = group.type === 'Selector';
            const nowDelay = getLatestDelay(proxies[group.now || '']?.history ?? group.history);
            const nowTier = getDelayTier(nowDelay);

            return (
              <div key={group.name} className="proxy-group-card glass-card">
                <div className="proxy-group-header" onClick={() => toggleCollapse(group.name)}>
                  <div className="proxy-group-title-area">
                    <div className="proxy-group-title-row">
                      <h3>{group.name}</h3>
                      <span className={`group-type-badge ${group.type.toLowerCase()}`}>
                        {group.type}
                      </span>
                      <span className="mini-tag">{group.all?.length || 0} 节点</span>
                    </div>
                    <div className="proxy-group-subtitle">
                      当前出口：<strong>{group.now || '无'}</strong>
                      <span className={`delay-badge ${nowTier} mono`}>{getDelayLabel(nowDelay)}</span>
                    </div>
                  </div>

                  <div className="proxy-group-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className={`btn-secondary small ${isTestingGroup ? 'loading' : ''}`}
                      onClick={() => testGroupDelay(group.name)}
                      disabled={isTestingGroup}
                    >
                      <Zap size={14} className={isTestingGroup ? 'spin-icon' : ''} />
                      <span>{isTestingGroup ? '测速中...' : '全组测速'}</span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => toggleCollapse(group.name)}
                      aria-label="展开或折叠"
                    >
                      {isCollapsed ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div
                    className={`proxy-nodes-grid ${
                      settings.compactProxyCards ? 'compact' : ''
                    }`}
                  >
                    {members.length === 0 ? (
                      <div className="empty-inline">没有匹配筛选条件的节点</div>
                    ) : (
                      members.map((nodeName) => {
                        const node = proxies[nodeName];
                        const isSelected = group.now === nodeName;
                        const delay = getLatestDelay(node?.history);
                        const tier = getDelayTier(delay);
                        const isTesting = Boolean(testingNodes[nodeName]);
                        const region = extractRegionTag(nodeName);

                        return (
                          <div
                            key={`${group.name}-${nodeName}`}
                            className={`proxy-node-card ${isSelected ? 'selected' : ''} ${
                              canSelect ? 'selectable' : 'readonly'
                            }`}
                            onClick={() => {
                              if (canSelect) {
                                switchProxy(group.name, nodeName);
                              } else {
                                testSingleProxyDelay(nodeName);
                              }
                            }}
                            title={
                              canSelect
                                ? `点击将「${group.name}」切换为 ${nodeName}`
                                : `${group.type} 自动选择组 · 点击测速此节点`
                            }
                          >
                            {isSelected && <span className="selected-star">✦</span>}
                            <div className="node-top-row">
                              <span className="node-flag">{region.emoji}</span>
                              <span className="node-name" title={nodeName}>
                                {nodeName}
                              </span>
                            </div>

                            <div className="node-bottom-row">
                              <div className="node-tags">
                                <span className="protocol-tag mono">{node?.type || 'Proxy'}</span>
                                {node?.udp && <span className="udp-tag mono">UDP</span>}
                              </div>

                              <button
                                type="button"
                                className={`delay-badge interactive ${tier} mono`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  testSingleProxyDelay(nodeName);
                                }}
                                title="点击单独测速"
                                disabled={isTesting}
                              >
                                {isTesting ? '···' : getDelayLabel(delay)}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
};
