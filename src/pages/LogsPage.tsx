import React, { useMemo, useState } from 'react';
import { Download, Pause, Play, Search, Terminal, Trash2 } from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { LogEntry } from '../types/mihomo';

type LevelFilter = 'all' | LogEntry['type'];

const LEVEL_TABS: Array<{ id: LevelFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'debug', label: 'DEBUG' },
  { id: 'info', label: 'INFO' },
  { id: 'warning', label: 'WARN' },
  { id: 'error', label: 'ERROR' },
];

export const LogsPage: React.FC = () => {
  const { logs, logsPaused, setLogsPaused, clearLogs, notify } = useMihomo();
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [query, setQuery] = useState('');

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      if (levelFilter !== 'all' && entry.type !== levelFilter) return false;
      if (q && !entry.payload.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [logs, levelFilter, query]);

  const handleExport = () => {
    if (filteredLogs.length === 0) {
      notify('当前没有可导出的日志', 'warning');
      return;
    }
    const content = filteredLogs
      .map((l) => `[${l.timestamp}] [${l.type.toUpperCase()}] ${l.payload}`)
      .join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kirahomo-logs-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`已导出 ${filteredLogs.length} 条日志`, 'success');
  };

  return (
    <div className="page-stack">
      <section className="toolbar-card glass-card">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            type="text"
            placeholder="搜索日志关键字 (域名 / 策略组 / DNS / TUN)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="toolbar-controls">
          <div className="level-filter-group">
            {LEVEL_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`chip-btn mini ${levelFilter === t.id ? 'active' : ''}`}
                onClick={() => setLevelFilter(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`chip-btn ${logsPaused ? 'active' : ''}`}
            onClick={() => setLogsPaused((v) => !v)}
          >
            {logsPaused ? <Play size={14} /> : <Pause size={14} />}
            <span>{logsPaused ? '恢复接收' : '暂停滚动'}</span>
          </button>

          <button type="button" className="chip-btn" onClick={handleExport}>
            <Download size={14} /> 导出
          </button>

          <button type="button" className="btn-danger small" onClick={clearLogs}>
            <Trash2 size={14} /> 清空
          </button>
        </div>
      </section>

      <section className="logs-terminal glass-card">
        <div className="terminal-topbar">
          <div className="terminal-dots">
            <span className="dot pink" />
            <span className="dot amber" />
            <span className="dot cyan" />
          </div>
          <div className="terminal-title mono">
            <Terminal size={13} />
            <span>kirahomo://stream/logs · 共 {filteredLogs.length} 条记录</span>
          </div>
          <div className="live-pill small">
            <span className={`live-dot ${logsPaused ? 'paused' : ''}`} />
            {logsPaused ? 'PAUSED' : 'STREAMING'}
          </div>
        </div>

        <div className="terminal-body mono">
          {filteredLogs.length === 0 ? (
            <div className="terminal-empty">等待 Mihomo 核心推送星轨日志流... ✨</div>
          ) : (
            filteredLogs.map((entry) => (
              <div key={entry.id} className={`log-line ${entry.type}`}>
                <span className="log-time">{entry.timestamp}</span>
                <span className={`log-level ${entry.type}`}>{entry.type.toUpperCase()}</span>
                <span className="log-payload">{entry.payload}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
