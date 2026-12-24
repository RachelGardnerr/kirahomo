import React, { useState } from 'react';
import { Check, CheckCircle2, Plus, Server, Sparkles, Trash2, Wifi, X, AlertCircle } from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { BackendProfile } from '../types/mihomo';

interface BackendModalProps {
  open: boolean;
  onClose: () => void;
}

export const BackendModal: React.FC<BackendModalProps> = ({ open, onClose }) => {
  const {
    profiles,
    activeProfile,
    selectProfile,
    addProfile,
    deleteProfile,
    testBackendConnection,
    notify,
  } = useMihomo();

  const [name, setName] = useState('');
  const [protocol, setProtocol] = useState<'http' | 'https'>('http');
  const [host, setHost] = useState('127.0.0.1');
  const [port, setPort] = useState('9090');
  const [secret, setSecret] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const probe: BackendProfile = {
      id: 'probe',
      name: name || '测试连接',
      protocol,
      host: host.trim() || '127.0.0.1',
      port: port.trim(),
      secret,
      isDemo: false,
    };
    const res = await testBackendConnection(probe);
    setTesting(false);
    if (res.ok) {
      setTestResult({ ok: true, text: `连接成功！Mihomo 内核版本：${res.version}` });
    } else {
      setTestResult({ ok: false, text: `连接失败：${res.error}` });
    }
  };

  const handleAddAndConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!host.trim()) {
      notify('请填写后端地址或主机名', 'warning');
      return;
    }
    const created = addProfile({
      name: name.trim() || `⚡ ${host.trim()}:${port.trim() || '9090'}`,
      protocol,
      host: host.trim(),
      port: port.trim(),
      secret: secret.trim(),
      isDemo: false,
    });
    selectProfile(created.id);
    setName('');
    setSecret('');
    setTestResult(null);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel glass-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-icon-badge">
              <Server size={18} />
            </span>
            <div>
              <h3>连接 Mihomo 后端控制器</h3>
              <p>管理本地 / 远程 Mihomo External Controller 或切换次元演示空间</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="section-label">已保存的星轨后端</div>
          <div className="backend-list">
            {profiles.map((p) => {
              const isActive = p.id === activeProfile.id;
              return (
                <div
                  key={p.id}
                  className={`backend-item ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    selectProfile(p.id);
                    onClose();
                  }}
                >
                  <div className="backend-item-main">
                    <div className="backend-item-title">
                      {p.isDemo ? <Sparkles size={14} className="accent-pink-icon" /> : <Wifi size={14} />}
                      <span>{p.name}</span>
                      {isActive && (
                        <span className="mini-tag active">
                          <Check size={11} /> 当前连接
                        </span>
                      )}
                    </div>
                    <div className="backend-item-sub mono">
                      {p.isDemo
                        ? '内置实时模拟流量与节点引擎 · 零配置即刻体验'
                        : `${p.protocol}://${p.host}${p.port ? `:${p.port}` : ''}${p.secret ? ' · Secret 已配置' : ''}`}
                    </div>
                  </div>
                  {!p.isDemo && (
                    <button
                      type="button"
                      className="icon-btn danger-ghost"
                      title="删除此后端"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteProfile(p.id);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="section-label" style={{ marginTop: 20 }}>
            新增真实 Mihomo 后端
          </div>
          <form className="backend-form" onSubmit={handleAddAndConnect}>
            <div className="form-row">
              <div className="form-field">
                <label>节点备注名称</label>
                <input
                  type="text"
                  placeholder="例如：软路由主节点 / 本机 Clash.Meta"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="form-field small">
                <label>协议</label>
                <select value={protocol} onChange={(e) => setProtocol(e.target.value as 'http' | 'https')}>
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label>主机地址 (Host)</label>
                <input
                  type="text"
                  placeholder="127.0.0.1 或 router.lan"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  required
                />
              </div>
              <div className="form-field small">
                <label>端口 (Port)</label>
                <input
                  type="text"
                  placeholder="9090"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                />
              </div>
            </div>

            <div className="form-field">
              <label>访问密钥 (Secret，可留空)</label>
              <input
                type="password"
                placeholder="对应 config.yaml 中的 secret 字段"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
              />
            </div>

            {testResult && (
              <div className={`probe-banner ${testResult.ok ? 'ok' : 'fail'}`}>
                {testResult.ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{testResult.text}</span>
              </div>
            )}

            <div className="form-actions">
              <button type="button" className="btn-secondary" onClick={handleTest} disabled={testing}>
                {testing ? '探测中...' : '⚡ 测试连通性'}
              </button>
              <button type="submit" className="btn-primary">
                <Plus size={15} /> 添加并连接
              </button>
            </div>
          </form>

          <div className="deploy-tip">
            <strong>💡 部署到 Mihomo 配置参考：</strong>
            <code className="mono">
              external-controller: 0.0.0.0:9090 | external-ui: ./ui
            </code>
            <span>（也支持 URL 参数自动连接，例如 <code>?host=127.0.0.1&amp;port=9090&amp;secret=xxx</code>）</span>
          </div>
        </div>
      </div>
    </div>
  );
};
