import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  Filter,
  List,
  RefreshCw,
  Rows2,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { NavTab, ProxyItem, ProxyLayoutCols } from '../types/mihomo';
import {
  extractRegionTag,
  getDelayLabel,
  getDelayTier,
  getGroupCurrentDelay,
  getProxyLatestDelay,
  hasEmbeddedOrLeadingEmoji,
  isProxyGroupType,
  isRealSubscriptionProvider,
  sortProxyGroupsByConfigOrder,
} from '../utils/format';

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
    groupTestStats,
    settings,
    updateSettings,
    switchProxy,
    testSingleProxyDelay,
    testGroupDelay,
    refreshAll,
  } = useMihomo();

  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [onlyAlive, setOnlyAlive] = useState(false);
  // 策略组默认全部折叠（仅在用户主动点开或点击“全部展开”后展开）
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const layoutCols: ProxyLayoutCols = settings.proxyLayoutCols === 2 ? 2 : 1;

  const proxyGroups = useMemo(() => {
    const list = Object.values(proxies).filter(
      (item) => isProxyGroupType(item.type) && !item.hidden && Array.isArray(item.all)
    );
    return sortProxyGroupsByConfigOrder(proxies, list);
  }, [proxies]);

  const realSubsCount = useMemo(
    () => Object.values(proxyProviders).filter((p) => isRealSubscriptionProvider(p)).length,
    [proxyProviders]
  );

  const toggleCollapse = (name: string) => {
    setCollapsed((prev) => {
      const current = prev[name] ?? true;
      return { ...prev, [name]: !current };
    });
  };

  const setAllCollapsed = (value: boolean) => {
    const next: Record<string, boolean> = {};
    proxyGroups.forEach((g) => {
      next[g.name] = value;
    });
    setCollapsed(next);
  };

  const getMemberDelay = (group: ProxyItem, nodeName: string): number | null => {
    const node = proxies[nodeName];
    if (!node) return null;
    if (isProxyGroupType(node.type)) {
      return getGroupCurrentDelay(proxies, node, group.testUrl || settings.latencyTestUrl);
    }
    return getProxyLatestDelay(node, [group.testUrl, settings.latencyTestUrl]);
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
        const delay = getMemberDelay(group, nodeName);
        if (delay !== null && delay <= 0) return false;
      }
      return true;
    });

    if (sortMode === 'default') return filtered;

    return [...filtered].sort((a, b) => {
      if (sortMode === 'name-asc') return a.localeCompare(b, 'zh-CN');
      const da = getMemberDelay(group, a);
      const db = getMemberDelay(group, b);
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

          {/* 单排 / 双排布局切换胶囊 */}
          <div className="cols-toggle-group" role="group" aria-label="布局列数切换">
            <button
              type="button"
              className={`cols-toggle-btn ${layoutCols === 1 ? 'active' : ''}`}
              onClick={() => updateSettings({ proxyLayoutCols: 1 })}
              title="单排显示策略组与节点"
            >
              <Rows2 size={13} />
              <span>单排</span>
            </button>
            <button
              type="button"
              className={`cols-toggle-btn ${layoutCols === 2 ? 'active' : ''}`}
              onClick={() => updateSettings({ proxyLayoutCols: 2 })}
              title="双排显示策略组与节点"
            >
              <Columns2 size={13} />
              <span>双排</span>
            </button>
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
            title="切换紧凑/标准节点卡片密度"
          >
            <List size={14} />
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
              <Sparkles size={13} /> 订阅 ({realSubsCount})
            </button>
          )}
          <button type="button" className="icon-btn" onClick={refreshAll} title="刷新节点列表">
            <RefreshCw size={15} />
          </button>
        </div>
      </section>

      {/* 策略组卡片网格（支持单排 / 双排；默认折叠，展开的策略组自动横跨整行防止挤压） */}
      <section className={`proxy-groups-grid cols-${layoutCols}`}>
        {proxyGroups.length === 0 ? (
          <div className="empty-card glass-card span-all">
            <Sparkles size={28} />
            <h3>暂无可用代理策略组</h3>
            <p>请确认 Mihomo 后端已连接，或点击右上角切换回次元演示空间</p>
          </div>
        ) : (
          proxyGroups.map((group) => {
            // 默认全部折叠；若正在搜索节点，自动展开含匹配节点的组方便查看
            const members = getFilteredMembers(group);
            const hasSearchQuery = search.trim().length > 0;
            const isCollapsed = hasSearchQuery
              ? members.length === 0
              : collapsed[group.name] ?? true;

            const isTestingGroup = Boolean(testingGroups[group.name]);
            const lastTestStats = groupTestStats[group.name];
            const canSelect = group.type === 'Selector';
            const nowDelay = getGroupCurrentDelay(proxies, group, settings.latencyTestUrl);
            const nowTier = getDelayTier(nowDelay);
            const isTwoColCollapsed = layoutCols === 2 && isCollapsed;

            return (
              <div
                key={group.name}
                className={`proxy-group-card glass-card ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}
              >
                {isTwoColCollapsed ? (
                  <div
                    className="proxy-group-header compact-header two-col-card-header"
                    onClick={() => toggleCollapse(group.name)}
                  >
                    <div className="two-col-top-row">
                      <h3 className="truncate" title={group.name}>
                        {group.name}
                      </h3>
                      <span className={`group-type-badge ${group.type.toLowerCase()}`}>
                        {group.type}
                      </span>
                    </div>

                    <div className="two-col-now-row" title={group.now || '无'}>
                      <span className={`two-col-now-dot ${nowTier}`} />
                      <strong className="truncate">{group.now || '无'}</strong>
                    </div>

                    <div className="two-col-footer-row">
                      <div className="two-col-status-left">
                        <span className={`delay-badge ${nowTier} mono`}>
                          {getDelayLabel(nowDelay)}
                        </span>
                        {lastTestStats ? (
                          <span
                            className="two-col-count mono"
                            title={`最近全组测速：成功 ${lastTestStats.success} 个，失败 ${lastTestStats.fail} 个`}
                          >
                            ✓{lastTestStats.success}/✕{lastTestStats.fail}
                          </span>
                        ) : (
                          <span className="two-col-count mono" title={`${group.all?.length || 0} 个节点`}>
                            {group.all?.length || 0}项
                          </span>
                        )}
                      </div>
                      <div className="proxy-group-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className={`icon-btn tiny ${isTestingGroup ? 'spinning' : ''}`}
                          onClick={() => testGroupDelay(group.name)}
                          disabled={isTestingGroup}
                          title="测速本组全部节点"
                        >
                          <Zap size={12} className={isTestingGroup ? 'spin-icon' : ''} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn tiny"
                          onClick={() => toggleCollapse(group.name)}
                          aria-label="展开策略组"
                        >
                          <ChevronDown size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className="proxy-group-header"
                    onClick={() => toggleCollapse(group.name)}
                  >
                    <div className="proxy-group-title-area">
                      <div className="proxy-group-title-row">
                        <h3 className="truncate" title={group.name}>
                          {group.name}
                        </h3>
                        <span className={`group-type-badge ${group.type.toLowerCase()}`}>
                          {group.type}
                        </span>
                        <span className="mini-tag">{group.all?.length || 0} 节点</span>
                      </div>
                      <div className="proxy-group-subtitle">
                        <span className="truncate" title={group.now || '无'}>
                          当前：<strong>{group.now || '无'}</strong>
                        </span>
                        <span className={`delay-badge ${nowTier} mono`}>
                          {getDelayLabel(nowDelay)}
                        </span>
                        {lastTestStats && (
                          <span
                            className="group-test-summary mono"
                            title={`全组测速统计：共 ${lastTestStats.total} 个，成功 ${lastTestStats.success} 个，失败 ${lastTestStats.fail} 个`}
                          >
                            <span className="summary-ok">成功 {lastTestStats.success}</span>
                            <span className="summary-sep">·</span>
                            <span className={lastTestStats.fail > 0 ? 'summary-fail' : 'summary-muted'}>
                              失败 {lastTestStats.fail}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="proxy-group-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className={`btn-secondary small ${isTestingGroup ? 'loading' : ''}`}
                        onClick={() => testGroupDelay(group.name)}
                        disabled={isTestingGroup}
                        title="测速本组全部节点"
                      >
                        <Zap size={13} className={isTestingGroup ? 'spin-icon' : ''} />
                        <span>{isTestingGroup ? '测速中...' : '全组测速'}</span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn small"
                        onClick={() => toggleCollapse(group.name)}
                        aria-label="展开或折叠"
                      >
                        {isCollapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                      </button>
                    </div>
                  </div>
                )}

                {!isCollapsed && (
                  <div
                    className={`proxy-nodes-grid cols-${layoutCols} ${
                      settings.compactProxyCards ? 'compact' : ''
                    }`}
                  >
                    {members.length === 0 ? (
                      <div className="empty-inline">没有匹配筛选条件的节点</div>
                    ) : (
                      members.map((nodeName) => {
                        const node = proxies[nodeName];
                        const isSelected = group.now === nodeName;
                        const delay = getMemberDelay(group, nodeName);
                        const tier = getDelayTier(delay);
                        const isTesting = Boolean(testingNodes[nodeName]);
                        const region = extractRegionTag(nodeName);
                        const showPrefixFlag = !hasEmbeddedOrLeadingEmoji(nodeName);
                        const memberTestOpts = {
                          testUrl: group.testUrl,
                          expectedStatus: group.expectedStatus,
                        };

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
                                testSingleProxyDelay(nodeName, memberTestOpts);
                              }
                            }}
                            title={
                              canSelect
                                ? `点击将「${group.name}」切换为 ${nodeName}（点击右侧延迟标签可单独测速）`
                                : `${group.type} 自动选择组 · 点击测速此节点`
                            }
                          >
                            {isSelected && <span className="selected-star">✦</span>}
                            <div className="node-top-row">
                              {showPrefixFlag && <span className="node-flag">{region.emoji}</span>}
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
                                className={`delay-badge interactive ${tier} ${
                                  isTesting ? 'testing' : ''
                                } mono`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  testSingleProxyDelay(nodeName, memberTestOpts);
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
