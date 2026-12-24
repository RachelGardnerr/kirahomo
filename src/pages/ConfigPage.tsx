import React, { useRef } from 'react';
import {
  Database,
  Image as ImageIcon,
  Palette,
  Power,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Upload,
  UserCircle2,
  X,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { LogLevel, ProxyMode, ThemeId } from '../types/mihomo';

const THEME_PRESETS: Array<{
  id: ThemeId;
  name: string;
  subtitle: string;
  swatches: [string, string, string];
  previewBg: string;
}> = [
  {
    id: 'starlight',
    name: '🌌 星夜观测站',
    subtitle: '深靛星穹 × 樱粉星光玻璃拟态',
    swatches: ['#0f172a', '#ff7eb6', '#38bdf8'],
    previewBg: 'linear-gradient(135deg, #17163b 0%, #37256b 55%, #1e4068 100%)',
  },
  {
    id: 'sakura',
    name: '🌸 樱花晴空',
    subtitle: '新海诚晴空云海 × 清透浅色玻璃',
    swatches: ['#f8fafc', '#f472b6', '#0ea5e9'],
    previewBg: 'linear-gradient(135deg, #7dd3fc 0%, #fde2f3 58%, #ffffff 100%)',
  },
  {
    id: 'cyber-berry',
    name: '🍓 电波甜莓',
    subtitle: '秋叶原霓虹暗夜 × 高能洋红电波',
    swatches: ['#190b28', '#ff4d9d', '#22d3ee'],
    previewBg: 'linear-gradient(135deg, #240834 0%, #6b1457 52%, #133c55 100%)',
  },
];

export const ConfigPage: React.FC = () => {
  const {
    config,
    settings,
    updateConfig,
    switchMode,
    reloadConfig,
    flushFakeIp,
    flushDns,
    upgradeGeo,
    restartCore,
    updateSettings,
    resetSettings,
    notify,
    speakMascot,
  } = useMihomo();

  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'customWallpaper' | 'customAvatar',
    label: string
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      notify(`${label}文件过大，请选择 4.5MB 以内的图片`, 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSettings({ [field]: reader.result });
        notify(`已应用自定义${label}！`, 'success');
        speakMascot(`哇~ 新的${label}换上去超级好看呢！✨`, 'excited');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="page-stack">
      <div className="config-two-col">
        {/* 左栏：Mihomo 内核运行控制 */}
        <div className="config-col">
          <section className="panel-card glass-card">
            <div className="panel-card-header">
              <div className="panel-title-wrap">
                <Sliders size={18} className="accent-cyan-icon" />
                <div>
                  <h2>Mihomo 内核配置</h2>
                  <p>实时热修改运行参数（通过 PATCH /configs 同步）</p>
                </div>
              </div>
            </div>

            <div className="setting-list">
              <div className="setting-row">
                <div>
                  <div className="setting-title">运行代理模式</div>
                  <div className="setting-desc">切换规则分流 / 全局代理 / 直连放行</div>
                </div>
                <select
                  className="anime-select"
                  value={config?.mode || 'rule'}
                  onChange={(e) => switchMode(e.target.value as ProxyMode)}
                >
                  <option value="rule">🌸 Rule (规则分流)</option>
                  <option value="global">🌌 Global (全局代理)</option>
                  <option value="direct">🍃 Direct (全部直连)</option>
                </select>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">日志输出等级</div>
                  <div className="setting-desc">控制 WebSocket 日志流推送粒度</div>
                </div>
                <select
                  className="anime-select"
                  value={config?.['log-level'] || 'info'}
                  onChange={(e) => updateConfig({ 'log-level': e.target.value as LogLevel })}
                >
                  <option value="debug">debug</option>
                  <option value="info">info</option>
                  <option value="warning">warning</option>
                  <option value="error">error</option>
                  <option value="silent">silent</option>
                </select>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">允许局域网共享 (Allow LAN)</div>
                  <div className="setting-desc">允许同一 Wi-Fi 下的手机/主机连接本机代理</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(config?.['allow-lan'])}
                    onChange={(e) => updateConfig({ 'allow-lan': e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">启用 IPv6 协议栈</div>
                  <div className="setting-desc">允许解析和转发 IPv6 流量数据包</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(config?.ipv6)}
                    onChange={(e) => updateConfig({ ipv6: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">TUN 虚拟网卡接管</div>
                  <div className="setting-desc">
                    堆栈：{config?.tun?.stack || 'mixed'} · 设备：{config?.tun?.device || 'Mihomo'}
                  </div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(config?.tun?.enable)}
                    onChange={(e) =>
                      updateConfig({
                        tun: { ...(config?.tun || {}), enable: e.target.checked },
                      })
                    }
                  />
                  <span className="switch-slider" />
                </label>
              </div>
            </div>

            {/* 端口总览 */}
            <div className="ports-grid mono">
              <div className="port-chip">
                <span>Mixed</span>
                <strong>{config?.['mixed-port'] || '--'}</strong>
              </div>
              <div className="port-chip">
                <span>HTTP</span>
                <strong>{config?.port || '--'}</strong>
              </div>
              <div className="port-chip">
                <span>SOCKS</span>
                <strong>{config?.['socks-port'] || '--'}</strong>
              </div>
              <div className="port-chip">
                <span>Redir</span>
                <strong>{config?.['redir-port'] || '--'}</strong>
              </div>
            </div>
          </section>

          {/* 测速与维护工具箱 */}
          <section className="panel-card glass-card">
            <div className="panel-card-header">
              <div className="panel-title-wrap">
                <Shield size={18} className="accent-pink-icon" />
                <div>
                  <h2>测速与核心维护</h2>
                  <p>延迟测试基准地址与一键维护操作</p>
                </div>
              </div>
            </div>

            <div className="setting-list">
              <div className="form-field">
                <label>节点测速 URL (Latency Test URL)</label>
                <input
                  type="text"
                  value={settings.latencyTestUrl}
                  onChange={(e) => updateSettings({ latencyTestUrl: e.target.value })}
                  placeholder="https://www.gstatic.com/generate_204"
                />
              </div>

              <div className="form-field">
                <label>测速超时时间：{settings.latencyTimeout} ms</label>
                <input
                  type="range"
                  min={1500}
                  max={10000}
                  step={500}
                  value={settings.latencyTimeout}
                  onChange={(e) => updateSettings({ latencyTimeout: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="maintenance-btns">
              <button type="button" className="btn-secondary" onClick={reloadConfig}>
                <RotateCcw size={14} /> 重载配置
              </button>
              <button type="button" className="btn-secondary" onClick={flushFakeIp}>
                <Sparkles size={14} /> 清空 Fake-IP
              </button>
              <button type="button" className="btn-secondary" onClick={flushDns}>
                <Database size={14} /> 清空 DNS
              </button>
              <button type="button" className="btn-secondary" onClick={upgradeGeo}>
                <Shield size={14} /> 更新 GEO 库
              </button>
              <button type="button" className="btn-danger" onClick={restartCore}>
                <Power size={14} /> 重启核心
              </button>
            </div>
          </section>
        </div>

        {/* 右栏：二次元美学工坊 */}
        <div className="config-col">
          <section className="panel-card glass-card">
            <div className="panel-card-header">
              <div className="panel-title-wrap">
                <Palette size={18} className="accent-pink-icon" />
                <div>
                  <h2>二次元美学工坊 ✨</h2>
                  <p>切换氛围主题、自定义二次元壁纸与专属看板娘</p>
                </div>
              </div>
              <button type="button" className="text-link-btn" onClick={resetSettings}>
                恢复默认
              </button>
            </div>

            {/* 三套二次元预设主题 */}
            <div className="theme-preset-grid">
              {THEME_PRESETS.map((preset) => {
                const active = settings.theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`theme-card ${active ? 'active' : ''}`}
                    onClick={() => {
                      updateSettings({ theme: preset.id });
                      speakMascot(`世界线切换为【${preset.name}】！感觉焕然一新呢~ ✨`, 'excited');
                    }}
                  >
                    <div className="theme-preview" style={{ background: preset.previewBg }}>
                      <div className="theme-swatches">
                        {preset.swatches.map((hex) => (
                          <span key={hex} style={{ backgroundColor: hex }} />
                        ))}
                      </div>
                    </div>
                    <div className="theme-card-name">{preset.name}</div>
                    <div className="theme-card-sub">{preset.subtitle}</div>
                  </button>
                );
              })}
            </div>

            {/* 玻璃拟态与特效微调 */}
            <div className="setting-list" style={{ marginTop: 18 }}>
              <div className="form-field">
                <label>毛玻璃卡片不透明度：{Math.round(settings.glassOpacity * 100)}%</label>
                <input
                  type="range"
                  min={0.35}
                  max={0.92}
                  step={0.03}
                  value={settings.glassOpacity}
                  onChange={(e) => updateSettings({ glassOpacity: Number(e.target.value) })}
                />
              </div>

              <div className="form-field">
                <label>卡片背景高斯模糊：{settings.backgroundBlur} px</label>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={settings.backgroundBlur}
                  onChange={(e) => updateSettings({ backgroundBlur: Number(e.target.value) })}
                />
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">飘落樱花 & 星尘粒子特效</div>
                  <div className="setting-desc">轻量化 Canvas 氛围动画，关闭可进一步省电</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={settings.showParticles}
                    onChange={(e) => updateSettings({ showParticles: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="setting-row">
                <div>
                  <div className="setting-title">显示右下角二次元看板娘</div>
                  <div className="setting-desc">实时播报测速与节点切换状态，支持点击互动</div>
                </div>
                <label className="anime-switch">
                  <input
                    type="checkbox"
                    checked={settings.showMascot}
                    onChange={(e) => updateSettings({ showMascot: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>

              <div className="form-field">
                <label>看板娘昵称</label>
                <input
                  type="text"
                  value={settings.mascotName}
                  onChange={(e) => updateSettings({ mascotName: e.target.value })}
                  placeholder="Kira · 星穹导航员"
                />
              </div>

              {/* 自定义壁纸 & 看板娘上传 */}
              <div className="custom-media-grid">
                <div className="custom-media-box">
                  <div className="custom-media-title">
                    <ImageIcon size={15} /> 自定义背景壁纸
                  </div>
                  <p>支持本地二次元插画上传或外部图片链接</p>
                  <input
                    ref={wallpaperInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageUpload(e, 'customWallpaper', '背景壁纸')}
                  />
                  <div className="custom-media-actions">
                    <button
                      type="button"
                      className="btn-secondary small"
                      onClick={() => wallpaperInputRef.current?.click()}
                    >
                      <Upload size={13} /> 上传图片
                    </button>
                    {settings.customWallpaper && (
                      <button
                        type="button"
                        className="icon-btn danger-ghost small"
                        onClick={() => updateSettings({ customWallpaper: '' })}
                        title="清除自定义壁纸"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="custom-media-box">
                  <div className="custom-media-title">
                    <UserCircle2 size={15} /> 自定义看板娘立绘
                  </div>
                  <p>换上你的本命角色头像，本地安全保存</p>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageUpload(e, 'customAvatar', '看板娘头像')}
                  />
                  <div className="custom-media-actions">
                    <button
                      type="button"
                      className="btn-secondary small"
                      onClick={() => avatarInputRef.current?.click()}
                    >
                      <Upload size={13} /> 上传头像
                    </button>
                    {settings.customAvatar && (
                      <button
                        type="button"
                        className="icon-btn danger-ghost small"
                        onClick={() => updateSettings({ customAvatar: '' })}
                        title="恢复默认 Kira 头像"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
