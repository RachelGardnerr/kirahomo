import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Pause,
  Play,
  Search,
  Trash2,
  Waypoints,
  X,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { ConnectionItem, MihomoConfig } from '../types/mihomo';
import {
  getEmbeddedRoutingModeHint,
  getKiraBoxDaemonBaseUrl,
  isEmbeddedInKiraBox,
} from '../utils/appBridge';
import { formatBytes, formatDuration, formatSpeed } from '../utils/format';

type ConnSortKey = 'downloadSpeed' | 'uploadSpeed' | 'download' | 'start';

interface RoutingModeBadge {
  label: string;
  tone: 'tun' | 'tproxy' | 'ebpf' | 'redir' | 'proxy' | 'inner' | 'other';
  detail?: string;
}

function resolveConnectionRoutingBadge(conn: ConnectionItem): RoutingModeBadge {
  const rawType = (conn.metadata.type || '').trim();
  const inbound = (conn.metadata.inboundName || '').trim();
  const combined = `${rawType} ${inbound}`.toLowerCase();

  if (combined.includes('ebpf')) {
    return { label: 'eBPF', tone: 'ebpf', detail: inbound || rawType };
  }
  if (combined.includes('tproxy')) {
    return { label: 'TPROXY', tone: 'tproxy', detail: inbound || rawType };
  }
  if (combined.includes('tun')) {
    return { label: 'TUN', tone: 'tun', detail: inbound || rawType };
  }
  if (combined.includes('redir')) {
    return { label: 'Redir', tone: 'redir', detail: inbound || rawType };
  }
  if (combined.includes('inner')) {
    return { label: 'Inner', tone: 'inner', detail: inbound || rawType };
  }
  if (combined.includes('mixed')) {
    return { label: 'Mixed', tone: 'proxy', detail: inbound || rawType };
  }
  if (combined.includes('socks5') || combined.includes('socks4') || combined.includes('socks')) {
    return { label: rawType.toUpperCase() || 'SOCKS', tone: 'proxy', detail: inbound || rawType };
  }
  if (combined.includes('http')) {
    return { label: 'HTTP', tone: 'proxy', detail: inbound || rawType };
  }
  return {
    label: rawType || inbound || '未知',
    tone: 'other',
    detail: inbound || rawType || undefined,
  };
}

function resolveGlobalRoutingMode(
  daemonRoutingMode: string | null,
  config: MihomoConfig | null,
  connections: ConnectionItem[]
): { label: string; tone: RoutingModeBadge['tone']; proxyModeLabel: string } {
  const proxyModeLabel =
    config?.mode === 'global'
      ? '全局模式'
      : config?.mode === 'direct'
      ? '直连模式'
      : '规则分流';

  const dm = (daemonRoutingMode || '').trim().toLowerCase();
  if (dm === 'ebpf') {
    return { label: 'eBPF', tone: 'ebpf', proxyModeLabel };
  }
  if (dm === 'tproxy') {
    return { label: 'TPROXY', tone: 'tproxy', proxyModeLabel };
  }
  if (dm === 'tun') {
    const stack = config?.tun?.stack ? ` · ${config.tun.stack}` : '';
    return { label: `TUN${stack}`, tone: 'tun', proxyModeLabel };
  }

  if (config?.listeners?.some((l) => (l.type || '').toLowerCase() === 'ebpf')) {
    return { label: 'eBPF', tone: 'ebpf', proxyModeLabel };
  }
  if (config?.tun?.enable) {
    const stack = config.tun.stack ? ` · ${config.tun.stack}` : '';
    return { label: `TUN${stack}`, tone: 'tun', proxyModeLabel };
  }
  if ((config?.['tproxy-port'] ?? 0) > 0) {
    return { label: 'TPROXY', tone: 'tproxy', proxyModeLabel };
  }
  if ((config?.['redir-port'] ?? 0) > 0) {
    return { label: 'Redir', tone: 'redir', proxyModeLabel };
  }

  // 从当前活跃连接入站类型自动推断（如外部 liuran001/mihomo eBPF 分支）
  for (const c of connections) {
    const badge = resolveConnectionRoutingBadge(c);
    if (badge.tone === 'ebpf' || badge.tone === 'tun' || badge.tone === 'tproxy') {
      return { label: badge.label, tone: badge.tone, proxyModeLabel };
    }
  }

  if ((config?.['mixed-port'] ?? 0) > 0 || (config?.port ?? 0) > 0) {
    return { label: 'Mixed 代理', tone: 'proxy', proxyModeLabel };
  }
  return { label: '代理监听', tone: 'other', proxyModeLabel };
}

export const ConnectionsPage: React.FC = () => {
  const {
    connections,
    config,
    uploadTotal,
    downloadTotal,
    connectionsPaused,
    setConnectionsPaused,
    closeConnection,
    closeAllConnections,
  } = useMihomo();

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<ConnSortKey>('downloadSpeed');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [daemonRoutingMode, setDaemonRoutingMode] = useState<string | null>(() =>
    getEmbeddedRoutingModeHint()
  );

  // 内嵌于 KiraBox 时同步守护进程当前激活的路由模式（TUN / TPROXY / eBPF）
  useEffect(() => {
    if (!isEmbeddedInKiraBox()) return;
    let active = true;
    const baseUrl = getKiraBoxDaemonBaseUrl();
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 3000);
    fetch(`${baseUrl}/api/status?_t=${Date.now()}`, {
      signal: ctrl.signal,
      cache: 'no-store',
    })
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data: { routing_mode?: string } | null) => {
        if (active && data?.routing_mode) {
          setDaemonRoutingMode(String(data.routing_mode));
        }
      })
      .catch(() => {
        // 保持 URL 提示或由 Mihomo config / 连接元数据推断
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
    return () => {
      active = false;
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, []);

  const globalRouting = useMemo(
    () => resolveGlobalRoutingMode(daemonRoutingMode, config, connections),
    [daemonRoutingMode, config, connections]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = connections.filter((c) => {
      if (!q) return true;
      const target = (c.metadata.host || c.metadata.destinationIP || '').toLowerCase();
      const proc = (c.metadata.processPath || '').toLowerCase();
      const chain = c.chains.join(' ').toLowerCase();
      const rule = `${c.rule} ${c.rulePayload}`.toLowerCase();
      const routeBadge = resolveConnectionRoutingBadge(c);
      const route = `${c.metadata.type || ''} ${c.metadata.inboundName || ''} ${routeBadge.label} ${c.metadata.dnsMode || ''}`.toLowerCase();
      return (
        target.includes(q) ||
        proc.includes(q) ||
        chain.includes(q) ||
        rule.includes(q) ||
        route.includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'downloadSpeed') return (b.downloadSpeed || 0) - (a.downloadSpeed || 0);
      if (sortBy === 'uploadSpeed') return (b.uploadSpeed || 0) - (a.uploadSpeed || 0);
      if (sortBy === 'download') return b.download - a.download;
      return new Date(b.start).getTime() - new Date(a.start).getTime();
    });
  }, [connections, query, sortBy]);

  const extractProcessName = (path?: string) => {
    if (!path) return 'System';
    const parts = path.split(/[\\/]/);
    return parts[parts.length - 1] || path;
  };

  return (
    <div className="page-stack">
      {/* 顶部汇总统计与控制（含当前路由模式） */}
      <section className="toolbar-card glass-card">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            type="text"
            placeholder="过滤域名、目标 IP、进程名、路由模式 (TUN/TPROXY/eBPF) 或代理链..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="toolbar-controls">
          <div className="conn-summary-pills mono">
            <span
              className={`route-mode-pill ${globalRouting.tone}`}
              title={`当前全局路由模式：${globalRouting.label} · 代理模式：${globalRouting.proxyModeLabel}`}
            >
              <Waypoints size={12} />
              <span>路由 {globalRouting.label}</span>
              <span className="route-mode-sep">·</span>
              <span>{globalRouting.proxyModeLabel}</span>
            </span>
            <span className="pill-badge purple">{connections.length} 活跃</span>
            <span className="pill-badge cyan">↓ {formatBytes(downloadTotal)}</span>
            <span className="pill-badge pink">↑ {formatBytes(uploadTotal)}</span>
          </div>

          <div className="select-pill">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as ConnSortKey)}>
              <option value="downloadSpeed">按下载速度排序</option>
              <option value="uploadSpeed">按上传速度排序</option>
              <option value="download">按累计流量排序</option>
              <option value="start">按最新建立排序</option>
            </select>
          </div>

          <button
            type="button"
            className={`chip-btn ${connectionsPaused ? 'active' : ''}`}
            onClick={() => setConnectionsPaused((v) => !v)}
          >
            {connectionsPaused ? <Play size={14} /> : <Pause size={14} />}
            <span>{connectionsPaused ? '继续刷新' : '暂停列表'}</span>
          </button>

          <button type="button" className="btn-danger small" onClick={closeAllConnections}>
            <Trash2 size={14} /> 全部断开
          </button>
        </div>
      </section>

      {/* 桌面端连接表格 */}
      <section className="table-card glass-card desktop-table-only">
        <div className="table-scroll">
          <table className="anime-table">
            <thead>
              <tr>
                <th style={{ width: '28%' }}>目标主机 / 进程</th>
                <th>路由 / 协议</th>
                <th>命中规则</th>
                <th>星轨代理链</th>
                <th>实时速率</th>
                <th>累计流量</th>
                <th>时长</th>
                <th style={{ width: 54 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="table-empty">
                    {query ? '未找到符合筛选条件的连接' : '当前没有活跃连接，星轨安静流淌中 ✨'}
                  </td>
                </tr>
              ) : (
                filtered.map((conn) => {
                  const host = conn.metadata.host || conn.metadata.destinationIP;
                  const port = conn.metadata.destinationPort;
                  const procName = extractProcessName(conn.metadata.processPath);
                  const isExpanded = expandedId === conn.id;
                  const reversedChains = [...conn.chains].reverse();
                  const routeBadge = resolveConnectionRoutingBadge(conn);

                  return (
                    <React.Fragment key={conn.id}>
                      <tr
                        className={`clickable-row ${isExpanded ? 'expanded' : ''}`}
                        onClick={() => setExpandedId(isExpanded ? null : conn.id)}
                      >
                        <td>
                          <div className="conn-host-cell">
                            <span className="expand-caret">
                              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </span>
                            <div className="conn-host-text">
                              <div className="conn-host-main mono" title={`${host}:${port}`}>
                                {host}
                                <span className="conn-port">:{port}</span>
                              </div>
                              <div className="conn-proc-sub">{procName}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="conn-proto-stack mono">
                            <span
                              className={`route-badge ${routeBadge.tone}`}
                              title={
                                routeBadge.detail
                                  ? `入站路由：${routeBadge.detail}`
                                  : `路由模式：${routeBadge.label}`
                              }
                            >
                              {routeBadge.label}
                            </span>
                            <span className={`net-badge ${conn.metadata.network.toLowerCase()}`}>
                              {conn.metadata.network.toUpperCase()}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="rule-cell">
                            <span className="mini-tag">{conn.rule}</span>
                            {conn.rulePayload && (
                              <span className="rule-payload mono" title={conn.rulePayload}>
                                {conn.rulePayload}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="chain-trail">
                            {reversedChains.map((c, idx) => (
                              <React.Fragment key={`${conn.id}-${c}-${idx}`}>
                                <span
                                  className={`chain-chip ${
                                    idx === reversedChains.length - 1 ? 'exit-node' : ''
                                  }`}
                                >
                                  {c}
                                </span>
                                {idx < reversedChains.length - 1 && <span className="chain-sep">›</span>}
                              </React.Fragment>
                            ))}
                          </div>
                        </td>
                        <td className="mono">
                          <div className="speed-stack">
                            <span className="down-text">
                              <ArrowDown size={11} /> {formatSpeed(conn.downloadSpeed || 0)}
                            </span>
                            <span className="up-text">
                              <ArrowUp size={11} /> {formatSpeed(conn.uploadSpeed || 0)}
                            </span>
                          </div>
                        </td>
                        <td className="mono">
                          <div className="speed-stack muted">
                            <span>↓ {formatBytes(conn.download)}</span>
                            <span>↑ {formatBytes(conn.upload)}</span>
                          </div>
                        </td>
                        <td className="mono muted">{formatDuration(conn.start)}</td>
                        <td>
                          <button
                            type="button"
                            className="icon-btn danger-ghost small"
                            title="断开此连接"
                            onClick={(e) => {
                              e.stopPropagation();
                              closeConnection(conn.id);
                            }}
                          >
                            <X size={14} />
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="detail-row">
                          <td colSpan={8}>
                            <div className="conn-detail-grid mono">
                              <div>
                                <span>连接 ID</span>
                                <strong>{conn.id}</strong>
                              </div>
                              <div>
                                <span>源地址</span>
                                <strong>
                                  {conn.metadata.sourceIP}:{conn.metadata.sourcePort}
                                </strong>
                              </div>
                              <div>
                                <span>目标 IP</span>
                                <strong>
                                  {conn.metadata.destinationIP || 'N/A'}:{conn.metadata.destinationPort}
                                </strong>
                              </div>
                              <div>
                                <span>路由模式 / DNS</span>
                                <strong>
                                  {routeBadge.label}
                                  {conn.metadata.inboundName ? ` (${conn.metadata.inboundName})` : ''} ·{' '}
                                  {conn.metadata.dnsMode || 'normal'}
                                </strong>
                              </div>
                              <div className="span-full">
                                <span>完整进程路径</span>
                                <strong>{conn.metadata.processPath || '未知进程'}</strong>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 手机端原生卡片列表（免横向滚动） */}
      <section className="mobile-cards-only">
        {filtered.length === 0 ? (
          <div className="empty-card glass-card">
            <p>{query ? '未找到符合筛选条件的连接' : '当前没有活跃连接，星轨安静流淌中 ✨'}</p>
          </div>
        ) : (
          filtered.map((conn) => {
            const host = conn.metadata.host || conn.metadata.destinationIP;
            const port = conn.metadata.destinationPort;
            const procName = extractProcessName(conn.metadata.processPath);
            const isExpanded = expandedId === conn.id;
            const reversedChains = [...conn.chains].reverse();
            const routeBadge = resolveConnectionRoutingBadge(conn);

            return (
              <div
                key={`m-${conn.id}`}
                className="mobile-item-card glass-card"
                onClick={() => setExpandedId(isExpanded ? null : conn.id)}
              >
                <div className="mobile-card-top">
                  <div className="mobile-card-title-wrap">
                    <div className="mobile-card-host mono">
                      {host}
                      <span className="conn-port">:{port}</span>
                    </div>
                    <div className="mobile-card-meta">
                      <span className={`route-badge ${routeBadge.tone} mono`}>
                        {routeBadge.label}
                      </span>
                      <span className={`net-badge ${conn.metadata.network.toLowerCase()} mono`}>
                        {conn.metadata.network.toUpperCase()}
                      </span>
                      <span>{procName}</span>
                      <span className="mono">· {formatDuration(conn.start)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn danger-ghost small"
                    title="断开此连接"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeConnection(conn.id);
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="chain-trail">
                  {reversedChains.map((c, idx) => (
                    <React.Fragment key={`m-${conn.id}-${c}-${idx}`}>
                      <span
                        className={`chain-chip ${
                          idx === reversedChains.length - 1 ? 'exit-node' : ''
                        }`}
                      >
                        {c}
                      </span>
                      {idx < reversedChains.length - 1 && <span className="chain-sep">›</span>}
                    </React.Fragment>
                  ))}
                </div>

                <div className="mobile-card-stats mono">
                  <span className="down-text">
                    <ArrowDown size={11} /> {formatSpeed(conn.downloadSpeed || 0)}
                  </span>
                  <span className="up-text">
                    <ArrowUp size={11} /> {formatSpeed(conn.uploadSpeed || 0)}
                  </span>
                  <span className="muted">
                    总 ↓{formatBytes(conn.download)} / ↑{formatBytes(conn.upload)}
                  </span>
                </div>

                {isExpanded && (
                  <div className="mobile-card-detail mono">
                    <div>
                      路由模式：{routeBadge.label}
                      {conn.metadata.inboundName ? ` (${conn.metadata.inboundName})` : ''} · DNS：
                      {conn.metadata.dnsMode || 'normal'}
                    </div>
                    <div>
                      规则：{conn.rule} {conn.rulePayload && `(${conn.rulePayload})`}
                    </div>
                    <div>
                      源：{conn.metadata.sourceIP}:{conn.metadata.sourcePort}
                    </div>
                    <div>
                      目标 IP：{conn.metadata.destinationIP || 'N/A'}:{conn.metadata.destinationPort}
                    </div>
                    {conn.metadata.processPath && <div>路径：{conn.metadata.processPath}</div>}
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
