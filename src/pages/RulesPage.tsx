import React, { useMemo, useState } from 'react';
import { BookMarked, ListFilter, RefreshCw, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import { formatRelativeTime } from '../utils/format';

type RulesSubTab = 'rules' | 'providers';

export const RulesPage: React.FC = () => {
  const { rules, ruleProviders, updateRuleProvider, updateAllRuleProviders, refreshAll } =
    useMihomo();
  const [subTab, setSubTab] = useState<RulesSubTab>('rules');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [providerQuery, setProviderQuery] = useState('');
  const [behaviorFilter, setBehaviorFilter] = useState('ALL');
  const [updatingAll, setUpdatingAll] = useState(false);
  const [limit, setLimit] = useState(120);

  const providersList = useMemo(() => Object.values(ruleProviders), [ruleProviders]);

  const ruleTypes = useMemo(() => {
    const set = new Set<string>();
    rules.forEach((r) => set.add(r.type));
    return ['ALL', ...Array.from(set)];
  }, [rules]);

  const behaviors = useMemo(() => {
    const set = new Set<string>();
    providersList.forEach((p) => {
      if (p.behavior) set.add(p.behavior);
    });
    return ['ALL', ...Array.from(set)];
  }, [providersList]);

  const filteredRules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rules.filter((r) => {
      if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
      if (!q) return true;
      return (
        r.payload.toLowerCase().includes(q) ||
        r.proxy.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q)
      );
    });
  }, [rules, query, typeFilter]);

  const filteredProviders = useMemo(() => {
    const q = providerQuery.trim().toLowerCase();
    return providersList.filter((p) => {
      if (behaviorFilter !== 'ALL' && p.behavior !== behaviorFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.behavior || '').toLowerCase().includes(q) ||
        (p.format || '').toLowerCase().includes(q)
      );
    });
  }, [providersList, providerQuery, behaviorFilter]);

  const totalRuleCount = useMemo(
    () => providersList.reduce((acc, p) => acc + (p.ruleCount || 0), 0),
    [providersList]
  );

  const visibleRules = filteredRules.slice(0, limit);

  const handleUpdateAllRules = async () => {
    setUpdatingAll(true);
    try {
      await updateAllRuleProviders();
    } finally {
      setUpdatingAll(false);
    }
  };

  return (
    <div className="page-stack">
      {/* 顶部清晰切换：分流规则明细 vs 外部规则集合 */}
      <section className="subtab-bar glass-card">
        <div className="subtab-pills">
          <button
            type="button"
            className={`subtab-btn ${subTab === 'rules' ? 'active' : ''}`}
            onClick={() => setSubTab('rules')}
          >
            <ListFilter size={15} />
            <span>分流规则表</span>
            <span className="mini-tag mono">{rules.length}</span>
          </button>

          <button
            type="button"
            className={`subtab-btn ${subTab === 'providers' ? 'active' : ''}`}
            onClick={() => setSubTab('providers')}
          >
            <BookMarked size={15} />
            <span>规则集合 (Rule Providers)</span>
            <span className="mini-tag mono">{providersList.length}</span>
          </button>
        </div>

        <div className="subtab-right">
          {subTab === 'providers' && providersList.length > 0 && (
            <button
              type="button"
              className="btn-primary small"
              onClick={handleUpdateAllRules}
              disabled={updatingAll}
            >
              <RefreshCw size={14} className={updatingAll ? 'spin-icon' : ''} />
              <span>{updatingAll ? '更新中...' : '全部更新规则集'}</span>
            </button>
          )}
          <button type="button" className="icon-btn" onClick={refreshAll} title="刷新规则数据">
            <RefreshCw size={15} />
          </button>
        </div>
      </section>

      {subTab === 'rules' ? (
        <>
          {/* 规则搜索与过滤栏 */}
          <section className="toolbar-card glass-card">
            <div className="search-input-wrap">
              <Search size={16} />
              <input
                type="text"
                placeholder="搜索规则域名、关键词、Rule-Set 或目标策略组..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(120);
                }}
              />
            </div>

            <div className="toolbar-controls">
              <span className="pill-badge cyan mono">
                匹配 {filteredRules.length} / {rules.length}
              </span>
            </div>
          </section>

          {/* 类型快捷胶囊 */}
          <div className="filter-pills-row">
            {ruleTypes.map((type) => (
              <button
                key={type}
                type="button"
                className={`chip-btn ${typeFilter === type ? 'active' : ''}`}
                onClick={() => {
                  setTypeFilter(type);
                  setLimit(120);
                }}
              >
                {type === 'ALL' ? '✨ 全部类型' : type}
              </button>
            ))}
          </div>

          {/* 桌面端规则表格 */}
          <section className="table-card glass-card desktop-table-only">
            <div className="table-scroll">
              <table className="anime-table">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>#</th>
                    <th style={{ width: 170 }}>规则类型</th>
                    <th>匹配条件 (Payload)</th>
                    <th style={{ width: 220 }}>目标出站策略</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRules.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="table-empty">
                        没有匹配当前筛选的分流规则
                      </td>
                    </tr>
                  ) : (
                    visibleRules.map((rule, idx) => (
                      <tr key={`${rule.type}-${rule.payload}-${idx}`}>
                        <td className="mono muted">{idx + 1}</td>
                        <td>
                          <span className={`rule-type-pill ${rule.type.toLowerCase()} mono`}>
                            {rule.type}
                          </span>
                        </td>
                        <td className="mono">
                          <span>{rule.payload || '(默认兜底匹配)'}</span>
                          {typeof rule.size === 'number' && rule.size > 0 && (
                            <span className="mini-tag" style={{ marginLeft: 8 }}>
                              {rule.size.toLocaleString()} 项
                            </span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`proxy-target-pill ${
                              rule.proxy === 'REJECT' || rule.proxy.includes('拦截')
                                ? 'reject'
                                : rule.proxy === 'DIRECT'
                                ? 'direct'
                                : 'proxy'
                            }`}
                          >
                            {rule.proxy === 'REJECT' || rule.proxy.includes('拦截') ? (
                              <ShieldCheck size={13} />
                            ) : (
                              <Sparkles size={13} />
                            )}
                            <span>{rule.proxy}</span>
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {filteredRules.length > limit && (
              <div className="load-more-bar">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setLimit((prev) => prev + 150)}
                >
                  加载更多规则（剩余 {filteredRules.length - limit} 条）
                </button>
              </div>
            )}
          </section>

          {/* 手机端规则卡片列表 */}
          <section className="mobile-cards-only">
            {visibleRules.length === 0 ? (
              <div className="empty-card glass-card">
                <p>没有匹配当前筛选的分流规则</p>
              </div>
            ) : (
              visibleRules.map((rule, idx) => (
                <div key={`m-${rule.type}-${rule.payload}-${idx}`} className="mobile-item-card glass-card">
                  <div className="mobile-rule-top">
                    <span className={`rule-type-pill ${rule.type.toLowerCase()} mono`}>
                      {rule.type}
                    </span>
                    <span
                      className={`proxy-target-pill ${
                        rule.proxy === 'REJECT' || rule.proxy.includes('拦截')
                          ? 'reject'
                          : rule.proxy === 'DIRECT'
                          ? 'direct'
                          : 'proxy'
                      }`}
                    >
                      {rule.proxy === 'REJECT' || rule.proxy.includes('拦截') ? (
                        <ShieldCheck size={12} />
                      ) : (
                        <Sparkles size={12} />
                      )}
                      <span>{rule.proxy}</span>
                    </span>
                  </div>
                  <div className="mobile-rule-payload mono">
                    {rule.payload || '(默认兜底匹配)'}
                    {typeof rule.size === 'number' && rule.size > 0 && (
                      <span className="mini-tag" style={{ marginLeft: 8 }}>
                        {rule.size.toLocaleString()} 项
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}

            {filteredRules.length > limit && (
              <div className="load-more-bar">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setLimit((prev) => prev + 150)}
                >
                  加载更多规则（剩余 {filteredRules.length - limit} 条）
                </button>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          {/* 规则集搜索与汇总 */}
          <section className="toolbar-card glass-card">
            <div className="search-input-wrap">
              <Search size={16} />
              <input
                type="text"
                placeholder="搜索规则集合名称、行为类型 (domain / ipcidr / classical)..."
                value={providerQuery}
                onChange={(e) => setProviderQuery(e.target.value)}
              />
            </div>

            <div className="toolbar-controls">
              <span className="pill-badge purple mono">
                {providersList.length} 个集合 · 共 {totalRuleCount.toLocaleString()} 条目
              </span>
            </div>
          </section>

          {behaviors.length > 2 && (
            <div className="filter-pills-row">
              {behaviors.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`chip-btn ${behaviorFilter === b ? 'active' : ''}`}
                  onClick={() => setBehaviorFilter(b)}
                >
                  {b === 'ALL' ? '✨ 全部行为' : b}
                </button>
              ))}
            </div>
          )}

          {filteredProviders.length === 0 ? (
            <div className="empty-card glass-card">
              <BookMarked size={28} />
              <h3>暂无外部规则集合</h3>
              <p>当配置中包含 rule-providers 时，它们将在此独立分区展示并支持在线同步</p>
            </div>
          ) : (
            <section className="rule-providers-grid large">
              {filteredProviders.map((prov) => (
                <div key={prov.name} className="rule-provider-card glass-card">
                  <div className="rule-provider-top">
                    <div>
                      <div className="rule-provider-name">{prov.name}</div>
                      <div className="rule-provider-tags">
                        <span className="mini-tag">{prov.behavior}</span>
                        {prov.format && (
                          <span className="mini-tag mono">{prov.format.toUpperCase()}</span>
                        )}
                        <span className="mini-tag">{prov.vehicleType}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn small"
                      onClick={() => updateRuleProvider(prov.name)}
                      title="更新此规则集"
                    >
                      <RefreshCw size={14} />
                    </button>
                  </div>
                  <div className="rule-provider-foot">
                    <span className="mono">{prov.ruleCount.toLocaleString()} 条规则</span>
                    <span>更新于 {formatRelativeTime(prov.updatedAt)}</span>
                  </div>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
};
