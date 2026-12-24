import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Pause,
  Play,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  Type,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { LogEntry } from '../types/mihomo';

type LevelFilter = 'all' | LogEntry['type'];
type FontSizeMode = 'sm' | 'md' | 'lg';

const LEVEL_TABS: Array<{ id: LevelFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'debug', label: 'DEBUG' },
  { id: 'info', label: 'INFO' },
  { id: 'warning', label: 'WARN' },
  { id: 'error', label: 'ERROR' },
];

interface ParsedTrafficLog {
  protocol: string;
  source: string;
  target: string;
  rule: string;
  proxy: string;
}

// 解析标准 Mihomo 连接路由日志，让手机端一眼扫清 域名 / 规则 / 出站节点
function parseMihomoLog(payload: string): ParsedTrafficLog | null {
  // 匹配示例：[TCP] 127.0.0.1:45804 --> example.com:443 match RuleSet(cn) using 国内节点[CN-01]
  // 兼容 -->, ->, ──>, ⟶, → 等各类箭头写法
  const match = payload.match(
    /^\[([A-Za-z0-9_-]+)\]\s+(\S+)\s+(?:--+>|->|⟶|→)\s+(\S+)\s+match\s+(.+?)\s+using\s+(.+)$/
  );
  if (!match) return null;
  return {
    protocol: match[1].toUpperCase(),
    source: match[2],
    target: match[3],
    rule: match[4].trim(),
    proxy: match[5].trim(),
  };
}

function extractTagPrefix(payload: string): { tag: string | null; rest: string } {
  const m = payload.match(/^\[([A-Za-z0-9_-]+)\]\s+([\s\S]+)$/);
  if (!m) return { tag: null, rest: payload };
  return { tag: m[1].toUpperCase(), rest: m[2] };
}

export const LogsPage: React.FC = () => {
  const { logs, logsPaused, setLogsPaused, clearLogs, notify } = useMihomo();
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [query, setQuery] = useState('');
  const [structuredMode, setStructuredMode] = useState(true);
  const [fontSize, setFontSize] = useState<FontSizeMode>('md');
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  const handleCopyLine = async (entry: LogEntry) => {
    const text = `[${entry.timestamp}] [${entry.type.toUpperCase()}] ${entry.payload}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === entry.id ? null : cur)), 1400);
    } catch {
      notify('复制失败，请手动长按复制', 'warning');
    }
  };

  const cycleFontSize = () => {
    setFontSize((prev) => (prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'));
  };

  const fontSizeLabel = fontSize === 'sm' ? '紧凑' : fontSize === 'md' ? '标准' : '大字';

  return (
    <div className="page-stack">
      <section className="toolbar-card glass-card">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            type="text"
            placeholder="搜索日志关键字 (域名 / 策略组 / 节点 / DNS)..."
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
            className={`chip-btn mini ${structuredMode ? 'active' : ''}`}
            onClick={() => setStructuredMode((v) => !v)}
            title="切换结构化高亮视图与原始纯文本"
          >
            <Sparkles size={13} />
            <span>{structuredMode ? '易读高亮' : '原始文本'}</span>
          </button>

          <button
            type="button"
            className="chip-btn mini"
            onClick={cycleFontSize}
            title="调节日志字体大小"
          >
            <Type size={13} />
            <span>字号:{fontSizeLabel}</span>
          </button>

          <button
            type="button"
            className={`chip-btn mini ${logsPaused ? 'active' : ''}`}
            onClick={() => setLogsPaused((v) => !v)}
          >
            {logsPaused ? <Play size={13} /> : <Pause size={13} />}
            <span>{logsPaused ? '恢复' : '暂停'}</span>
          </button>

          <button type="button" className="chip-btn mini" onClick={handleExport}>
            <Download size={13} /> 导出
          </button>

          <button type="button" className="btn-danger small" onClick={clearLogs}>
            <Trash2 size={13} /> 清空
          </button>
        </div>
      </section>

      <section className="logs-terminal glass-card">
        <div className="terminal-topbar">
          <div className="terminal-left">
            <div className="terminal-dots">
              <span className="dot pink" />
              <span className="dot amber" />
              <span className="dot cyan" />
            </div>
            <div className="terminal-title mono">
              <Terminal size={13} />
              <span className="terminal-path-full">kirahomo://stream/logs · </span>
              <span>{filteredLogs.length} 条记录</span>
            </div>
          </div>
          <div className="live-pill small">
            <span className={`live-dot ${logsPaused ? 'paused' : ''}`} />
            <span>{logsPaused ? '已暂停' : 'LIVE'}</span>
          </div>
        </div>

        <div className={`terminal-body size-${fontSize}`}>
          {filteredLogs.length === 0 ? (
            <div className="terminal-empty">等待 Mihomo 核心推送星轨日志流... ✨</div>
          ) : (
            filteredLogs.map((entry) => {
              const parsed = structuredMode ? parseMihomoLog(entry.payload) : null;
              const fallbackTag = !parsed && structuredMode ? extractTagPrefix(entry.payload) : null;
              const isReject = parsed
                ? /REJECT|拦截|广告/i.test(parsed.proxy)
                : /REJECT|拦截/i.test(entry.payload);
              const isDirect = parsed ? /^DIRECT$/i.test(parsed.proxy) : false;

              return (
                <article key={entry.id} className={`log-line ${entry.type}`}>
                  <div className="log-meta-bar">
                    <div className="log-meta-left">
                      <span className={`log-level ${entry.type} mono`}>
                        {entry.type === 'warning' ? 'WARN' : entry.type.toUpperCase()}
                      </span>
                      {(parsed?.protocol || fallbackTag?.tag) && (
                        <span
                          className={`log-proto-tag mono ${
                            (parsed?.protocol || fallbackTag?.tag || '').toLowerCase()
                          }`}
                        >
                          {parsed?.protocol || fallbackTag?.tag}
                        </span>
                      )}
                      {parsed && (
                        <span className="log-src-pill mono" title={`来源 ${parsed.source}`}>
                          {parsed.source}
                        </span>
                      )}
                    </div>

                    <div className="log-meta-right">
                      <span className="log-time mono">{entry.timestamp}</span>
                      <button
                        type="button"
                        className="log-copy-btn"
                        onClick={() => handleCopyLine(entry)}
                        title="复制此条日志"
                        aria-label="复制此条日志"
                      >
                        {copiedId === entry.id ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>

                  {parsed ? (
                    <div className="log-structured-body">
                      <div className="log-target-host mono">{parsed.target}</div>
                      <div className="log-route-tags">
                        <span className="log-rule-chip mono">{parsed.rule}</span>
                        <span className="log-arrow">→</span>
                        <span
                          className={`log-proxy-chip ${
                            isReject ? 'reject' : isDirect ? 'direct' : 'proxy'
                          }`}
                        >
                          {parsed.proxy}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="log-payload mono">
                      {fallbackTag?.tag ? fallbackTag.rest : entry.payload}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
