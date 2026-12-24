import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Pause,
  Play,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import { formatBytes, formatDuration, formatSpeed } from '../utils/format';

type ConnSortKey = 'downloadSpeed' | 'uploadSpeed' | 'download' | 'start';

export const ConnectionsPage: React.FC = () => {
  const {
    connections,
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = connections.filter((c) => {
      if (!q) return true;
      const target = (c.metadata.host || c.metadata.destinationIP || '').toLowerCase();
      const proc = (c.metadata.processPath || '').toLowerCase();
      const chain = c.chains.join(' ').toLowerCase();
      const rule = `${c.rule} ${c.rulePayload}`.toLowerCase();
      return target.includes(q) || proc.includes(q) || chain.includes(q) || rule.includes(q);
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
      {/* 顶部汇总统计与控制 */}
      <section className="toolbar-card glass-card">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            type="text"
            placeholder="过滤域名、目标 IP、进程名、规则或出站代理链..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="toolbar-controls">
          <div className="conn-summary-pills mono">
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
                <th style={{ width: '30%' }}>目标主机 / 进程</th>
                <th>协议</th>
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
                          <span className={`net-badge ${conn.metadata.network.toLowerCase()} mono`}>
                            {conn.metadata.network.toUpperCase()}
                          </span>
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
                                <span>DNS 模式 / 类型</span>
                                <strong>
                                  {conn.metadata.dnsMode || 'normal'} · {conn.metadata.type}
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
