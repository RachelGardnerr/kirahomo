import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Link2,
  RefreshCw,
  Rocket,
  Terminal,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { CoreChannel, CoreSourceId } from '../types/mihomo';

interface CorePreset {
  id: Exclude<CoreSourceId, 'custom'>;
  name: string;
  repo: string;
  badge: string;
  desc: string;
}

const CORE_PRESETS: CorePreset[] = [
  {
    id: 'official',
    name: '官方 Mihomo 核心',
    repo: 'MetaCubeX/mihomo',
    badge: 'Official',
    desc: 'MetaCubeX 主线官方稳定版 / Alpha 预发布版',
  },
  {
    id: 'liuran001',
    name: 'liuran001 魔改核心',
    repo: 'liuran001/mihomo',
    badge: 'eBPF / Smart',
    desc: '支持 eBPF 透明代理与 Smart 策略组 (baka 分支)',
  },
];

interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface CoreReleaseCheck {
  repo: string;
  tag: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  assets: ReleaseAsset[];
  hasUpdate: boolean;
  error?: string;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '未知';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function normalizeVersionToken(ver?: string): string {
  if (!ver) return '';
  return ver
    .trim()
    .replace(/^mihomo\s*/i, '')
    .replace(/^meta\s*/i, '')
    .toLowerCase();
}

function applyMirrorPrefix(url: string, prefix: string): string {
  const cleanUrl = url.trim();
  const cleanPrefix = prefix.trim();
  if (!cleanUrl || !cleanPrefix) return cleanUrl;
  if (cleanUrl.startsWith(cleanPrefix)) return cleanUrl;
  if (!/^https?:\/\/github\.com\//i.test(cleanUrl)) return cleanUrl;
  return `${cleanPrefix.endsWith('/') ? cleanPrefix : `${cleanPrefix}/`}${cleanUrl}`;
}

// 筛选出最常用的核心压缩包（过滤掉 .deb/.rpm/checksum 杂项方便用户选择）
function pickCommonAssets(assets: ReleaseAsset[]): ReleaseAsset[] {
  const interesting = assets.filter(
    (a) =>
      /\.(gz|zip)$/i.test(a.name) &&
      !/compatible|debug|cgo|go120/i.test(a.name) &&
      /(android-arm64|linux-arm64|linux-amd64|linux-armv7|windows-amd64|darwin-arm64)/i.test(a.name)
  );
  return (interesting.length > 0 ? interesting : assets.filter((a) => /\.(gz|zip)$/i.test(a.name))).slice(
    0,
    8
  );
}

export const CoreUpdateCard: React.FC = () => {
  const { version, settings, updateSettings, upgradeCore, notify, speakMascot } = useMihomo();

  const [checking, setChecking] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [forceUpgrade, setForceUpgrade] = useState(false);
  const [checkResult, setCheckResult] = useState<CoreReleaseCheck | null>(null);

  const currentCoreVer = version?.version || '未知';
  const isLiuranDetected = /baka|smart|ebpf/i.test(currentCoreVer);
  const isAlphaDetected = /alpha/i.test(currentCoreVer);

  const activeSource: CoreSourceId = settings.coreSource || 'official';
  const activeChannel: CoreChannel = settings.coreChannel || 'release';

  const targetRepo = useMemo(() => {
    if (activeSource === 'official') return 'MetaCubeX/mihomo';
    if (activeSource === 'liuran001') return 'liuran001/mihomo';
    const raw = (settings.customCoreRepo || '').trim();
    return raw.replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  }, [activeSource, settings.customCoreRepo]);

  const effectiveCustomUrl = applyMirrorPrefix(
    settings.customCoreDownloadUrl || '',
    settings.githubMirrorPrefix || ''
  );

  const handleCheckCoreVersion = async () => {
    if (!targetRepo || !targetRepo.includes('/')) {
      notify('请先选择内置核心源，或在自定义仓库栏填写如 owner/repo', 'warning');
      return;
    }

    setChecking(true);
    try {
      const endpoint =
        activeChannel === 'alpha'
          ? `https://api.github.com/repos/${targetRepo}/releases/tags/Prerelease-Alpha`
          : `https://api.github.com/repos/${targetRepo}/releases/latest`;

      let res = await fetch(endpoint, {
        headers: { Accept: 'application/vnd.github+json' },
      });

      // 若该仓库没有 Prerelease-Alpha 标签，自动回退读取最新列表第一个 Release
      if (!res.ok && activeChannel === 'alpha') {
        const listRes = await fetch(
          `https://api.github.com/repos/${targetRepo}/releases?per_page=5`,
          { headers: { Accept: 'application/vnd.github+json' } }
        );
        if (listRes.ok) {
          const list = (await listRes.json()) as Array<{
            tag_name?: string;
            name?: string;
            published_at?: string;
            html_url?: string;
            assets?: ReleaseAsset[];
          }>;
          const alphaItem = list.find((r) => /alpha|pre/i.test(r.tag_name || '')) || list[0];
          if (alphaItem) {
            const latestTag = alphaItem.tag_name || alphaItem.name || 'latest';
            const hasUpdate =
              normalizeVersionToken(currentCoreVer) !== normalizeVersionToken(latestTag);
            setCheckResult({
              repo: targetRepo,
              tag: latestTag,
              name: alphaItem.name || latestTag,
              publishedAt: alphaItem.published_at || '',
              htmlUrl: alphaItem.html_url || `https://github.com/${targetRepo}/releases`,
              assets: pickCommonAssets(alphaItem.assets || []),
              hasUpdate,
            });
            notify(`已获取 ${targetRepo} 最新版本：${latestTag}`, 'success');
            return;
          }
        }
      }

      if (!res.ok) {
        throw new Error(`GitHub API HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        tag_name?: string;
        name?: string;
        published_at?: string;
        html_url?: string;
        assets?: ReleaseAsset[];
      };

      let latestTag = data.tag_name || 'latest';
      // Alpha 标签下的真实版本常在 name 或 version.txt 中（如 Prerelease-Alpha）
      if (latestTag === 'Prerelease-Alpha' && data.name && data.name !== latestTag) {
        latestTag = data.name;
      }

      const curNorm = normalizeVersionToken(currentCoreVer);
      const latNorm = normalizeVersionToken(latestTag);
      const hasUpdate = Boolean(latNorm && curNorm && !curNorm.includes(latNorm) && curNorm !== latNorm);

      setCheckResult({
        repo: targetRepo,
        tag: latestTag,
        name: data.name || latestTag,
        publishedAt: data.published_at || '',
        htmlUrl: data.html_url || `https://github.com/${targetRepo}/releases`,
        assets: pickCommonAssets(data.assets || []),
        hasUpdate,
      });

      if (hasUpdate) {
        notify(`检测到 ${targetRepo} 新版本：${latestTag}`, 'info');
        speakMascot(`发现 ${targetRepo} 核心新版本 ${latestTag} 啦，随时可以升级哦~ ⚡`, 'excited');
      } else {
        notify(`当前核心与 ${targetRepo} (${latestTag}) 一致 ✨`, 'success');
        speakMascot(`检测完毕，当前核心版本 ${currentCoreVer} 已经是最新状态啦！🌸`, 'happy');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '无法连接 GitHub API';
      setCheckResult({
        repo: targetRepo,
        tag: '',
        name: '',
        publishedAt: '',
        htmlUrl: `https://github.com/${targetRepo}/releases`,
        assets: [],
        hasUpdate: false,
        error: msg,
      });
      notify(`检测核心版本失败：${msg}`, 'warning');
    } finally {
      setChecking(false);
    }
  };

  const handleTriggerUpgrade = async () => {
    setUpgrading(true);
    try {
      await upgradeCore({
        channel: activeChannel,
        force: forceUpgrade,
        customUrl: activeSource === 'custom' ? effectiveCustomUrl : undefined,
      });
    } finally {
      setUpgrading(false);
    }
  };

  const handleSelectAssetUrl = (asset: ReleaseAsset) => {
    updateSettings({
      coreSource: 'custom',
      customCoreDownloadUrl: asset.browser_download_url,
    });
    notify(`已将 ${asset.name} 填入自定义核心下载链接`, 'success');
  };

  const handleCopyReplaceScript = async () => {
    const url = effectiveCustomUrl;
    if (!url) {
      notify('请先填写自定义核心下载链接，或点击上方检测结果中的架构包自动填入', 'warning');
      return;
    }
    const isZip = /\.zip(\?|$)/i.test(url);
    const cmd = isZip
      ? `# 下载并解压自定义 Mihomo 核心 (.zip)\ncurl -fL "${url}" -o /tmp/mihomo-new.zip && unzip -o /tmp/mihomo-new.zip -d /tmp/mihomo-unpack && ls -lh /tmp/mihomo-unpack`
      : `# 下载并解压自定义 Mihomo 核心 (.gz，适用于 Linux / OpenWrt / Termux)\ncurl -fL "${url}" -o /tmp/mihomo-new.gz && gzip -dc /tmp/mihomo-new.gz > /tmp/mihomo-new && chmod +x /tmp/mihomo-new && /tmp/mihomo-new -v`;
    try {
      await navigator.clipboard.writeText(cmd);
      notify('已复制核心下载解压脚本到剪贴板', 'success');
    } catch {
      notify('复制失败，请手动复制下载链接', 'warning');
    }
  };

  return (
    <section className="panel-card glass-card">
      <div className="panel-card-header">
        <div className="panel-title-wrap">
          <Cpu size={18} className="accent-pink-icon" />
          <div>
            <h2>Mihomo 核心版本检测与更新 ⚡</h2>
            <p>内置官方核心、liuran001 核心，并支持自定义下载链接更新</p>
          </div>
        </div>
        <span className="pill-badge pink mono">{currentCoreVer}</span>
      </div>

      {/* 当前运行内核识别信息 */}
      <div className="panel-update-meta">
        <div className="update-meta-row">
          <span>当前运行内核</span>
          <div className="update-status-inline">
            <strong className="mono">{currentCoreVer}</strong>
            <span className="mini-tag">
              {isLiuranDetected ? '🌸 liuran001 分支' : '🏛️ 官方 MetaCubeX'}
            </span>
            {isAlphaDetected && <span className="mini-tag">Alpha</span>}
          </div>
        </div>
      </div>

      {/* 三大核心源选择器 */}
      <div className="core-source-grid">
        {CORE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`core-source-btn ${activeSource === preset.id ? 'active' : ''}`}
            onClick={() => updateSettings({ coreSource: preset.id })}
          >
            <div className="core-source-head">
              <strong>{preset.name}</strong>
              <span className="mini-tag mono">{preset.badge}</span>
            </div>
            <div className="core-source-repo mono">{preset.repo}</div>
            <small>{preset.desc}</small>
          </button>
        ))}

        <button
          type="button"
          className={`core-source-btn ${activeSource === 'custom' ? 'active' : ''}`}
          onClick={() => updateSettings({ coreSource: 'custom' })}
        >
          <div className="core-source-head">
            <strong>自定义核心源 / 下载链接</strong>
            <span className="mini-tag mono">Custom</span>
          </div>
          <div className="core-source-repo mono">
            {settings.customCoreRepo || '任意 GitHub 仓库或直链'}
          </div>
          <small>支持自定义版本仓库检测与自定义 .gz / .zip 链接</small>
        </button>
      </div>

      {/* 更新渠道与强制选项 */}
      <div className="setting-list">
        <div className="setting-row">
          <div>
            <div className="setting-title">更新频道 (Channel)</div>
            <div className="setting-desc">选择检测与热更新的发行通道</div>
          </div>
          <select
            className="anime-select"
            value={activeChannel}
            onChange={(e) => updateSettings({ coreChannel: e.target.value as CoreChannel })}
          >
            <option value="release">正式版 (Release)</option>
            <option value="alpha">测试版 (Alpha)</option>
            <option value="auto">跟随当前内核 (Auto)</option>
          </select>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">强制覆盖更新 (force=true)</div>
            <div className="setting-desc">即使版本号相同也强制重新下载覆盖当前核心</div>
          </div>
          <label className="anime-switch">
            <input
              type="checkbox"
              checked={forceUpgrade}
              onChange={(e) => setForceUpgrade(e.target.checked)}
            />
            <span className="switch-slider" />
          </label>
        </div>

        {/* 自定义源 / 自定义核心下载链接配置区 */}
        {activeSource === 'custom' && (
          <div className="custom-core-box">
            <div className="form-field">
              <label>自定义核心下载直链（.gz / .zip，用于自定义更新或直下）</label>
              <input
                type="text"
                value={settings.customCoreDownloadUrl || ''}
                onChange={(e) => updateSettings({ customCoreDownloadUrl: e.target.value })}
                placeholder="https://github.com/liuran001/mihomo/releases/download/.../mihomo-android-arm64-v8.gz"
              />
            </div>

            <div className="form-row">
              <div className="form-field">
                <label>自定义版本检测仓库（可选，owner/repo）</label>
                <input
                  type="text"
                  value={settings.customCoreRepo || ''}
                  onChange={(e) => updateSettings({ customCoreRepo: e.target.value })}
                  placeholder="例如：liuran001/mihomo 或 MetaCubeX/mihomo"
                />
              </div>
              <div className="form-field">
                <label>GitHub 加速镜像前缀（可选）</label>
                <input
                  type="text"
                  value={settings.githubMirrorPrefix || ''}
                  onChange={(e) => updateSettings({ githubMirrorPrefix: e.target.value })}
                  placeholder="例如：https://ghfast.top/"
                />
              </div>
            </div>

            <div className="core-tip-note">
              <Link2 size={13} />
              <span>
                点击「热更新核心」时会把自定义链接通过 <code>POST /upgrade?url=...</code>{' '}
                透传给内核；若当前标准内核源码固定了内置源地址，可直接点击下方「下载核心包」或「复制替换命令」快速换核。
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 版本检测结果展示 */}
      {checkResult && (
        <div className="panel-update-meta">
          {checkResult.error ? (
            <div className="probe-banner fail">
              <span>检测 {checkResult.repo} 失败：{checkResult.error}</span>
            </div>
          ) : (
            <>
              <div className="update-meta-row">
                <span>
                  远程最新 ({checkResult.repo})
                </span>
                <div className="update-status-inline">
                  <strong className="mono">{checkResult.tag}</strong>
                  {checkResult.hasUpdate ? (
                    <span className="pill-badge pink">发现新版本</span>
                  ) : (
                    <span className="mini-tag active">
                      <CheckCircle2 size={11} /> 已是最新
                    </span>
                  )}
                </div>
              </div>
              <div className="update-meta-row">
                <span>发布时间</span>
                <div className="update-status-inline">
                  <span className="mono">{formatDateTime(checkResult.publishedAt)}</span>
                  <a
                    href={checkResult.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-link-btn"
                  >
                    查看 Release →
                  </a>
                </div>
              </div>

              {checkResult.assets.length > 0 && (
                <div className="core-assets-wrap">
                  <div className="core-assets-label">
                    点击对应架构包，一键填入自定义下载链接：
                  </div>
                  <div className="core-assets-list">
                    {checkResult.assets.map((asset) => (
                      <button
                        key={asset.name}
                        type="button"
                        className="chip-btn mini mono"
                        onClick={() => handleSelectAssetUrl(asset)}
                        title={`大小 ${(asset.size / 1024 / 1024).toFixed(1)} MB · 点击填入自定义更新链接`}
                      >
                        <Download size={11} />
                        <span>{asset.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 核心操作按钮组 */}
      <div className="panel-update-actions">
        <button
          type="button"
          className="btn-primary"
          onClick={handleTriggerUpgrade}
          disabled={upgrading}
        >
          <Rocket size={15} className={upgrading ? 'spin-icon' : ''} />
          <span>
            {upgrading
              ? '正在升级核心...'
              : activeSource === 'custom' && effectiveCustomUrl
              ? '按自定义链接热更新核心'
              : '一键热更新核心'}
          </span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={handleCheckCoreVersion}
          disabled={checking}
        >
          <RefreshCw size={14} className={checking ? 'spin-icon' : ''} />
          <span>{checking ? '检测中...' : '检测核心版本'}</span>
        </button>

        {activeSource === 'custom' && effectiveCustomUrl && (
          <>
            <a
              href={effectiveCustomUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
              style={{ textDecoration: 'none' }}
            >
              <CloudDownload size={14} /> 下载核心包
            </a>
            <button type="button" className="btn-secondary" onClick={handleCopyReplaceScript}>
              <Terminal size={14} /> 复制替换命令
            </button>
          </>
        )}

        {activeSource !== 'custom' && targetRepo && (
          <a
            href={`https://github.com/${targetRepo}/releases`}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={14} /> Releases
          </a>
        )}

        {activeSource === 'custom' && effectiveCustomUrl && (
          <button
            type="button"
            className="icon-btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(effectiveCustomUrl);
                notify('已复制核心下载链接', 'success');
              } catch {
                notify('复制失败', 'warning');
              }
            }}
            title="复制下载链接"
          >
            <Copy size={14} />
          </button>
        )}
      </div>
    </section>
  );
};
