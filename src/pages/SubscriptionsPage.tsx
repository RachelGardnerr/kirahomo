import React, { useMemo, useState } from 'react';
import {
  Activity,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  HardDrive,
  Layers,
  RefreshCw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import {
  extractRegionTag,
  formatBytes,
  formatExpireDate,
  formatRelativeTime,
  formatRemainingDays,
  getDelayLabel,
  getDelayTier,
  getProxyLatestDelay,
  isRealSubscriptionProvider,
} from '../utils/format';

export const SubscriptionsPage: React.FC = () => {
  const {
    proxyProviders,
    proxies,
    testingNodes,
    settings,
    updateProxyProvider,
    healthCheckProxyProvider,
    updateAllProxyProviders,
    testSingleProxyDelay,
    refreshAll,
  } = useMihomo();

  const [query, setQuery] = useState('');
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [busyProvider, setBusyProvider] = useState<Record<string, boolean>>({});
  const [batchUpdating, setBatchUpdating] = useState(false);
  const [showCompatible, setShowCompatible] = useState(false);

  const { realSubscriptions, compatibleGroups } = useMemo(() => {
    const all = Object.values(proxyProviders);
    const subs = all
      .filter((p) => isRealSubscriptionProvider(p))
      .sort((a, b) => {
        const aHasTraffic = (a.subscriptionInfo?.Total ?? 0) > 0 ? 1 : 0;
        const bHasTraffic = (b.subscriptionInfo?.Total ?? 0) > 0 ? 1 : 0;
        if (aHasTraffic !== bHasTraffic) return bHasTraffic - aHasTraffic;
        return a.name.localeCompare(b.name, 'zh-CN');
      });
    const compat = all.filter((p) => !isRealSubscriptionProvider(p));
    return { realSubscriptions: subs, compatibleGroups: compat };
  }, [proxyProviders]);

  const filteredSubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return realSubscriptions;
    return realSubscriptions.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.vehicleType || '').toLowerCase().includes(q) ||
        (s.proxies || []).some((p) => p.name.toLowerCase().includes(q))
    );
  }, [realSubscriptions, query]);

  const stats = useMemo(() => {
    let totalNodes = 0;
    let totalUsed = 0;
    let totalQuota = 0;
    realSubscriptions.forEach((s) => {
      totalNodes += s.proxies?.length || 0;
      const sub = s.subscriptionInfo;
      if (sub) {
        totalUsed += (sub.Upload || 0) + (sub.Download || 0);
        totalQuota += sub.Total || 0;
      }
    });
    return {
      count: realSubscriptions.length,
      totalNodes,
      totalUsed,
      totalQuota,
      remaining: Math.max(0, totalQuota - totalUsed),
    };
  }, [realSubscriptions]);

  const runProviderTask = async (name: string, fn: () => Promise<void>) => {
    setBusyProvider((prev) => ({ ...prev, [name]: true }));
    try {
      await fn();
    } finally {
      setBusyProvider((prev) => ({ ...prev, [name]: false }));
    }
  };

  const handleUpdateAll = async () => {
    setBatchUpdating(true);
    try {
      await updateAllProxyProviders();
    } finally {
      setBatchUpdating(false);
    }
  };

  const toggleExpand = (name: string) => {
    setExpandedMap((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <div className="page-stack">
      {/* 订阅汇总指标 */}
      <section className="kpi-grid">
        <div className="kpi-card glass-card accent-pink">
          <div className="kpi-head">
            <span className="kpi-label">机场订阅源</span>
            <span className="kpi-icon pink">
              <CloudDownload size={19} />
            </span>
          </div>
          <div className="kpi-value mono">{stats.count}</div>
          <div className="kpi-foot">
            <span>已过滤内联组</span>
            <strong className="mono">{compatibleGroups.length} 项</strong>
          </div>
        </div>

        <div className="kpi-card glass-card accent-cyan">
          <div className="kpi-head">
            <span className="kpi-label">订阅节点总数</span>
            <span className="kpi-icon cyan">
              <Sparkles size={19} />
            </span>
          </div>
          <div className="kpi-value mono">{stats.totalNodes}</div>
          <div className="kpi-foot">
            <span>来源类型</span>
            <strong>HTTP / File</strong>
          </div>
        </div>

        <div className="kpi-card glass-card accent-purple">
          <div className="kpi-head">
            <span className="kpi-label">累计已用流量</span>
            <span className="kpi-icon purple">
              <HardDrive size={19} />
            </span>
          </div>
          <div className="kpi-value mono">{formatBytes(stats.totalUsed)}</div>
          <div className="kpi-foot">
            <span>总额度</span>
            <strong className="mono">
              {stats.totalQuota > 0 ? formatBytes(stats.totalQuota) : '未上报'}
            </strong>
          </div>
        </div>

        <div className="kpi-card glass-card accent-amber">
          <div className="kpi-head">
            <span className="kpi-label">剩余可用魔力</span>
            <span className="kpi-icon amber">
              <Activity size={19} />
            </span>
          </div>
          <div className="kpi-value mono">
            {stats.totalQuota > 0 ? formatBytes(stats.remaining) : '--'}
          </div>
          <div className="kpi-progress-bar">
            <div
              className="kpi-progress-fill"
              style={{
                width: `${
                  stats.totalQuota > 0
                    ? Math.max(4, Math.min(100, (stats.totalUsed / stats.totalQuota) * 100))
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      </section>

      {/* 工具栏 */}
      <section className="toolbar-card glass-card">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            type="text"
            placeholder="搜索机场订阅名称或订阅内节点..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="toolbar-controls">
          <button
            type="button"
            className="btn-primary small"
            onClick={handleUpdateAll}
            disabled={batchUpdating || realSubscriptions.length === 0}
          >
            <RefreshCw size={14} className={batchUpdating ? 'spin-icon' : ''} />
            <span>{batchUpdating ? '同步中...' : '全部更新订阅'}</span>
          </button>

          <button type="button" className="icon-btn" onClick={refreshAll} title="刷新列表">
            <RefreshCw size={15} />
          </button>
        </div>
      </section>

      {/* 外部机场订阅主卡片列表 */}
      <section className="subs-grid">
        {filteredSubs.length === 0 ? (
          <div className="empty-card glass-card">
            <CloudDownload size={28} />
            <h3>{query ? '没有匹配的订阅源' : '未检测到外部机场订阅 (Proxy Providers)'}</h3>
            <p>
              仅展示真正的 HTTP / File 外部订阅；Mihomo 内联策略组已自动归类隔离，不会干扰订阅视图。
            </p>
          </div>
        ) : (
          filteredSubs.map((prov) => {
            const sub = prov.subscriptionInfo;
            const upload = sub?.Upload || 0;
            const download = sub?.Download || 0;
            const used = upload + download;
            const total = sub?.Total || 0;
            const remaining = Math.max(0, total - used);
            const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
            const remainingDays = formatRemainingDays(sub?.Expire);
            const isExpanded = Boolean(expandedMap[prov.name]);
            const isBusy = Boolean(busyProvider[prov.name]);
            const subNodes = prov.proxies || [];

            return (
              <div key={prov.name} className="sub-card glass-card">
                <div className="sub-card-header">
                  <div className="sub-card-title-group">
                    <div className="sub-card-title-row">
                      <h3>{prov.name}</h3>
                      <span className="mini-tag mono">{prov.vehicleType}</span>
                      <span className="pill-badge cyan mono">{subNodes.length} 节点</span>
                      {remainingDays && (
                        <span
                          className={`pill-badge ${
                            remainingDays === '已到期' ? 'pink' : 'purple'
                          }`}
                        >
                          <CalendarClock size={11} /> {remainingDays}
                        </span>
                      )}
                    </div>
                    <div className="sub-card-meta">
                      <span>上次同步：{formatRelativeTime(prov.updatedAt)}</span>
                      <span>·</span>
                      <span>到期日期：{formatExpireDate(sub?.Expire)}</span>
                    </div>
                  </div>

                  <div className="sub-card-actions">
                    <button
                      type="button"
                      className="btn-secondary small"
                      disabled={isBusy}
                      onClick={() =>
                        runProviderTask(prov.name, () => healthCheckProxyProvider(prov.name))
                      }
                      title="对订阅内全部节点执行健康检查"
                    >
                      <Zap size={13} className={isBusy ? 'spin-icon' : ''} />
                      <span>健康检查</span>
                    </button>
                    <button
                      type="button"
                      className="btn-primary small"
                      disabled={isBusy}
                      onClick={() =>
                        runProviderTask(prov.name, () => updateProxyProvider(prov.name))
                      }
                      title="拉取最新订阅配置"
                    >
                      <RefreshCw size={13} className={isBusy ? 'spin-icon' : ''} />
                      <span>更新订阅</span>
                    </button>
                  </div>
                </div>

                {/* 流量配额进度区 */}
                {total > 0 ? (
                  <div className="sub-quota-box">
                    <div className="provider-bar large">
                      <div className="provider-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="sub-quota-details mono">
                      <span>
                        已用 <strong>{formatBytes(used)}</strong> ({pct.toFixed(1)}%)
                      </span>
                      <span>
                        剩余 <strong>{formatBytes(remaining)}</strong> / 总计 {formatBytes(total)}
                      </span>
                    </div>
                    <div className="sub-quota-split mono">
                      <span className="down-text">↓ 下载 {formatBytes(download)}</span>
                      <span className="up-text">↑ 上传 {formatBytes(upload)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="sub-no-quota">
                    该订阅未返回流量配额头信息（subscription-userinfo），节点同步功能正常可用 ✨
                  </div>
                )}

                {/* 展开订阅包含的节点 */}
                {subNodes.length > 0 && (
                  <div className="sub-nodes-section">
                    <button
                      type="button"
                      className="sub-expand-btn"
                      onClick={() => toggleExpand(prov.name)}
                    >
                      <span>
                        {isExpanded ? '收起订阅节点列表' : `查看包含的 ${subNodes.length} 个星轨节点`}
                      </span>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>

                    {isExpanded && (
                      <div className="proxy-nodes-grid compact sub-nodes-grid">
                        {subNodes.map((node) => {
                          const liveNode = proxies[node.name] || node;
                          const delay = getProxyLatestDelay(liveNode, [
                            prov.testUrl,
                            settings.latencyTestUrl,
                          ]);
                          const tier = getDelayTier(delay);
                          const isTesting = Boolean(testingNodes[node.name]);
                          const region = extractRegionTag(node.name);

                          return (
                            <div
                              key={`${prov.name}-${node.name}`}
                              className="proxy-node-card readonly"
                              onClick={() =>
                                testSingleProxyDelay(node.name, {
                                  providerName: prov.name,
                                  testUrl: prov.testUrl,
                                })
                              }
                              title="点击单独测速"
                            >
                              <div className="node-top-row">
                                <span className="node-flag">{region.emoji}</span>
                                <span className="node-name">{node.name}</span>
                              </div>
                              <div className="node-bottom-row">
                                <div className="node-tags">
                                  <span className="protocol-tag mono">{liveNode.type}</span>
                                  {liveNode.udp && <span className="udp-tag mono">UDP</span>}
                                </div>
                                <button
                                  type="button"
                                  className={`delay-badge interactive ${tier} ${
                                    isTesting ? 'testing' : ''
                                  } mono`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    testSingleProxyDelay(node.name, {
                                      providerName: prov.name,
                                      testUrl: prov.testUrl,
                                    });
                                  }}
                                  disabled={isTesting}
                                  title="点击单独测速"
                                >
                                  {isTesting ? '···' : getDelayLabel(delay)}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* 默认折叠的 Compatible 内联集合隔离区（避免与机场订阅混淆） */}
      {compatibleGroups.length > 0 && (
        <section className="panel-card glass-card compatible-section">
          <div
            className="compatible-header"
            onClick={() => setShowCompatible((v) => !v)}
            role="button"
            tabIndex={0}
          >
            <div className="panel-title-wrap">
              <Layers size={16} className="accent-purple-icon" />
              <div>
                <h2>内核内联代理集合 (Compatible · {compatibleGroups.length})</h2>
                <p>由策略组与规则配置自动生成的本地引用集合，非外部机场订阅（默认折叠隔离）</p>
              </div>
            </div>
            <button type="button" className="chip-btn mini">
              {showCompatible ? '收起' : '展开查看'}
              {showCompatible ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>

          {showCompatible && (
            <div className="compatible-chips">
              {compatibleGroups.map((g) => (
                <div key={g.name} className="compatible-chip">
                  <span className="compatible-chip-name">{g.name}</span>
                  <span className="mini-tag mono">{g.proxies?.length || 0} 节点</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
