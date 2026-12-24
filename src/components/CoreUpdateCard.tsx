import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Link2,
  RefreshCw,
  Rocket,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { CoreArchId, CoreChannel, CoreSourceId } from '../types/mihomo';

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

type ConcreteArch = Exclude<CoreArchId, 'auto'>;

const ARCH_OPTIONS: Array<{ id: CoreArchId; label: string }> = [
  { id: 'auto', label: '✨ 自动识别本地架构' },
  { id: 'android-arm64-v8', label: 'Android ARM64-v8 (手机主流)' },
  { id: 'android-amd64', label: 'Android x86_64' },
  { id: 'linux-arm64', label: 'Linux ARM64 (ARM 软路由/树莓派)' },
  { id: 'linux-amd64', label: 'Linux AMD64 (x86 软路由/服务器)' },
  { id: 'linux-armv7', label: 'Linux ARMv7' },
  { id: 'windows-amd64', label: 'Windows AMD64 (64位)' },
  { id: 'windows-arm64', label: 'Windows ARM64' },
  { id: 'darwin-arm64', label: 'macOS Apple Silicon (ARM64)' },
  { id: 'darwin-amd64', label: 'macOS Intel (AMD64)' },
];

const ARCH_LABELS: Record<ConcreteArch, string> = {
  'android-arm64-v8': 'Android ARM64-v8',
  'android-amd64': 'Android x86_64',
  'linux-arm64': 'Linux ARM64',
  'linux-amd64': 'Linux AMD64',
  'linux-armv7': 'Linux ARMv7',
  'windows-amd64': 'Windows AMD64',
  'windows-arm64': 'Windows ARM64',
  'darwin-arm64': 'macOS ARM64',
  'darwin-amd64': 'macOS AMD64',
};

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

// 综合内核连接进程路径、内核版本特征及客户端 UA/UA-CH 推断本地核心 OS 与 CPU 架构
function inferArchSync(
  uaArchHint: string,
  uaPlatformHint: string,
  processPaths: string[],
  versionStr: string
): { arch: ConcreteArch; reason: string } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const allPaths = processPaths.join(' ');
  const isArmUa = /arm64|aarch64|arm/i.test(`${uaArchHint} ${ua}`);

  // 1. 优先依据 Mihomo 实时连接中上报的本机进程路径判断核心真实运行系统
  if (/\.exe\b|[A-Za-z]:\\/.test(allPaths)) {
    return {
      arch: isArmUa ? 'windows-arm64' : 'windows-amd64',
      reason: '根据连接进程路径识别为 Windows 核心',
    };
  }
  if (/\/data\/|\/system\/|\bcom\.[a-z0-9_]+\./i.test(allPaths)) {
    return {
      arch: /x86_64|amd64/i.test(uaArchHint) ? 'android-amd64' : 'android-arm64-v8',
      reason: '根据进程特征识别为 Android 核心',
    };
  }
  if (/\/Applications\/|\/Users\//.test(allPaths)) {
    return {
      arch: isArmUa ? 'darwin-arm64' : 'darwin-amd64',
      reason: '根据进程路径识别为 macOS 核心',
    };
  }

  // 2. 结合当前客户端平台（手机本机访问 127.0.0.1 或局域网同架构设备）
  const platformStr = `${uaPlatformHint} ${ua}`;
  if (/android/i.test(platformStr)) {
    return {
      arch: /x86_64|amd64/i.test(uaArchHint) ? 'android-amd64' : 'android-arm64-v8',
      reason: '根据当前 Android 设备自动识别',
    };
  }
  if (/windows|win32|win64/i.test(platformStr)) {
    return {
      arch: /arm/i.test(uaArchHint) ? 'windows-arm64' : 'windows-amd64',
      reason: '根据当前 Windows 设备自动识别',
    };
  }
  if (/macintosh|mac os|darwin/i.test(platformStr)) {
    return {
      arch: /x86/i.test(uaArchHint) ? 'darwin-amd64' : 'darwin-arm64',
      reason: '根据当前 macOS 设备自动识别',
    };
  }
  if (/baka|ebpf/i.test(versionStr)) {
    return {
      arch: 'android-arm64-v8',
      reason: '根据 liuran001 核心特征推断',
    };
  }
  return {
    arch: isArmUa ? 'linux-arm64' : 'linux-amd64',
    reason: '根据 Linux 环境自动识别',
  };
}

// 为所有候选压缩包按目标架构打分，精准匹配最适合当前核心的升级包
function scoreAssetForArch(assetName: string, arch: ConcreteArch): number {
  const n = assetName.toLowerCase();
  if (!/\.(gz|zip)$/.test(n)) return -1;
  if (/(sha256|checksum|deb|rpm|pkg|compatible|debug|go120|cgo)/.test(n)) return 0;

  let score = 0;
  switch (arch) {
    case 'android-arm64-v8':
      if (n.includes('android-arm64-v8')) score = 100;
      else if (n.includes('android-arm64')) score = 85;
      break;
    case 'android-amd64':
      if (n.includes('android-amd64')) score = 100;
      break;
    case 'linux-arm64':
      if (n.includes('linux-arm64')) score = 100;
      break;
    case 'linux-amd64':
      if (n.includes('linux-amd64-v2')) score = 100;
      else if (n.includes('linux-amd64-v1')) score = 96;
      else if (/linux-amd64-v\d/.test(n)) score = 92;
      else if (n.includes('linux-amd64')) score = 88;
      break;
    case 'linux-armv7':
      if (n.includes('linux-armv7')) score = 100;
      break;
    case 'windows-amd64':
      if (n.includes('windows-amd64-v2')) score = 100;
      else if (n.includes('windows-amd64-v1')) score = 96;
      else if (n.includes('windows-amd64')) score = 92;
      if (score > 0 && n.endsWith('.zip')) score += 4;
      break;
    case 'windows-arm64':
      if (n.includes('windows-arm64')) score = 100;
      if (score > 0 && n.endsWith('.zip')) score += 4;
      break;
    case 'darwin-arm64':
      if (n.includes('darwin-arm64')) score = 100;
      break;
    case 'darwin-amd64':
      if (n.includes('darwin-amd64-v2')) score = 100;
      else if (n.includes('darwin-amd64')) score = 94;
      break;
  }
  return score;
}

function findBestAsset(assets: ReleaseAsset[], arch: ConcreteArch): ReleaseAsset | null {
  let best: ReleaseAsset | null = null;
  let bestScore = 0;
  for (const a of assets) {
    const s = scoreAssetForArch(a.name, arch);
    if (s > bestScore) {
      bestScore = s;
      best = a;
    }
  }
  return best;
}

function extractReadableArchTag(name: string): string {
  const m = name.match(
    /(android|linux|windows|darwin)-(arm64-v8|arm64|amd64-v\d|amd64|armv\d|386|mips[^\-.]*)/i
  );
  return m ? `${m[1]}-${m[2]}` : '通用包';
}

export const CoreUpdateCard: React.FC = () => {
  const { version, connections, settings, updateSettings, upgradeCore, notify, speakMascot } =
    useMihomo();

  const [checking, setChecking] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [forceUpgrade, setForceUpgrade] = useState(false);
  const [checkResult, setCheckResult] = useState<CoreReleaseCheck | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<ReleaseAsset | null>(null);
  const [showAllAssets, setShowAllAssets] = useState(false);
  const [uaHints, setUaHints] = useState<{ arch: string; platform: string }>({
    arch: '',
    platform: '',
  });

  // 异步读取 Chrome/Android WebView 高熵架构提示（更精准区分 arm64 / x86）
  useEffect(() => {
    const nav = navigator as Navigator & {
      userAgentData?: {
        platform?: string;
        getHighEntropyValues?: (hints: string[]) => Promise<{
          architecture?: string;
          platform?: string;
        }>;
      };
    };
    if (nav.userAgentData?.getHighEntropyValues) {
      nav.userAgentData
        .getHighEntropyValues(['architecture', 'platform'])
        .then((v) => {
          setUaHints({
            arch: v.architecture || '',
            platform: v.platform || nav.userAgentData?.platform || '',
          });
        })
        .catch(() => {
          // ignore
        });
    }
  }, []);

  const currentCoreVer = version?.version || '未知';
  const isLiuranDetected = /baka|smart|ebpf/i.test(currentCoreVer);
  const isAlphaDetected = /alpha/i.test(currentCoreVer);

  const processPaths = useMemo(
    () => connections.slice(0, 15).map((c) => c.metadata.processPath || '').filter(Boolean),
    [connections]
  );

  const detectedArchInfo = useMemo(
    () => inferArchSync(uaHints.arch, uaHints.platform, processPaths, currentCoreVer),
    [uaHints.arch, uaHints.platform, processPaths, currentCoreVer]
  );

  const activeSource: CoreSourceId = settings.coreSource || 'official';
  const activeChannel: CoreChannel = settings.coreChannel || 'release';
  const configuredArch: CoreArchId = settings.coreArch || 'auto';
  const effectiveArch: ConcreteArch =
    configuredArch === 'auto' ? detectedArchInfo.arch : configuredArch;

  const targetRepo = useMemo(() => {
    if (activeSource === 'official') return 'MetaCubeX/mihomo';
    if (activeSource === 'liuran001') return 'liuran001/mihomo';
    const raw = (settings.customCoreRepo || '').trim();
    return raw.replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  }, [activeSource, settings.customCoreRepo]);

  // 架构切换时，若已有检测结果则立即重新自动匹配最适合的核心包
  useEffect(() => {
    if (!checkResult || checkResult.assets.length === 0) return;
    const matched = findBestAsset(checkResult.assets, effectiveArch);
    if (matched) {
      setSelectedAsset(matched);
      updateSettings({ customCoreDownloadUrl: matched.browser_download_url });
    }
  }, [effectiveArch, checkResult, updateSettings]);

  const rawSelectedUrl =
    (activeSource === 'custom' ? settings.customCoreDownloadUrl : selectedAsset?.browser_download_url) ||
    settings.customCoreDownloadUrl ||
    '';
  const effectiveDownloadUrl = applyMirrorPrefix(rawSelectedUrl, settings.githubMirrorPrefix || '');

  const handleCheckCoreVersion = async () => {
    if (!targetRepo || !targetRepo.includes('/')) {
      notify('请先选择内置核心源，或在自定义仓库栏填写如 owner/repo', 'warning');
      return;
    }

    setChecking(true);
    setShowAllAssets(false);
    try {
      const endpoint =
        activeChannel === 'alpha'
          ? `https://api.github.com/repos/${targetRepo}/releases/tags/Prerelease-Alpha`
          : `https://api.github.com/repos/${targetRepo}/releases/latest`;

      const res = await fetch(endpoint, {
        headers: { Accept: 'application/vnd.github+json' },
      });

      let releaseData: {
        tag_name?: string;
        name?: string;
        published_at?: string;
        html_url?: string;
        assets?: ReleaseAsset[];
      } | null = null;

      if (res.ok) {
        releaseData = await res.json();
      } else if (activeChannel === 'alpha') {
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
          releaseData = list.find((r) => /alpha|pre/i.test(r.tag_name || '')) || list[0] || null;
        }
      }

      if (!releaseData) {
        throw new Error(`GitHub API HTTP ${res.status}`);
      }

      let latestTag = releaseData.tag_name || 'latest';
      if (latestTag === 'Prerelease-Alpha' && releaseData.name && releaseData.name !== latestTag) {
        latestTag = releaseData.name;
      }

      const downloadableAssets = (releaseData.assets || []).filter(
        (a) => /\.(gz|zip)$/i.test(a.name) && !/(sha256|checksum|debug)/i.test(a.name)
      );

      const curNorm = normalizeVersionToken(currentCoreVer);
      const latNorm = normalizeVersionToken(latestTag);
      const hasUpdate = Boolean(
        latNorm && curNorm && !curNorm.includes(latNorm) && curNorm !== latNorm
      );

      const bestAsset = findBestAsset(downloadableAssets, effectiveArch);

      setCheckResult({
        repo: targetRepo,
        tag: latestTag,
        name: releaseData.name || latestTag,
        publishedAt: releaseData.published_at || '',
        htmlUrl: releaseData.html_url || `https://github.com/${targetRepo}/releases`,
        assets: downloadableAssets,
        hasUpdate,
      });

      if (bestAsset) {
        setSelectedAsset(bestAsset);
        updateSettings({ customCoreDownloadUrl: bestAsset.browser_download_url });
      } else {
        setSelectedAsset(null);
      }

      if (hasUpdate) {
        notify(
          bestAsset
            ? `发现新版本 ${latestTag}，已自动匹配 ${ARCH_LABELS[effectiveArch]} 核心包`
            : `检测到 ${targetRepo} 新版本：${latestTag}`,
          'info'
        );
        speakMascot(
          `发现新核心 ${latestTag}，已按本地 ${ARCH_LABELS[effectiveArch]} 架构自动选好升级包啦~ ⚡`,
          'excited'
        );
      } else {
        notify(
          bestAsset
            ? `当前已是最新 (${latestTag})，已自动锁定本机 ${ARCH_LABELS[effectiveArch]} 包`
            : `当前核心与 ${targetRepo} (${latestTag}) 一致 ✨`,
          'success'
        );
        speakMascot(`检测完成！已根据本机架构选好对应核心包啦~ 🌸`, 'happy');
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
        customUrl: effectiveDownloadUrl || undefined,
      });
    } finally {
      setUpgrading(false);
    }
  };

  const handlePickAsset = (asset: ReleaseAsset) => {
    setSelectedAsset(asset);
    updateSettings({ customCoreDownloadUrl: asset.browser_download_url });
    notify(`已选中升级包：${asset.name}`, 'success');
  };

  const handleCopyReplaceScript = async () => {
    const url = effectiveDownloadUrl;
    if (!url) {
      notify('请先点击「检测核心版本」自动匹配架构包，或手动填入下载链接', 'warning');
      return;
    }
    const isZip = /\.zip(\?|$)/i.test(url);
    const cmd = isZip
      ? `# 下载并解压 Mihomo 核心 (${ARCH_LABELS[effectiveArch]})\ncurl -fL "${url}" -o /tmp/mihomo-new.zip && unzip -o /tmp/mihomo-new.zip -d /tmp/mihomo-unpack && ls -lh /tmp/mihomo-unpack`
      : `# 下载并解压 Mihomo 核心 (${ARCH_LABELS[effectiveArch]})\ncurl -fL "${url}" -o /tmp/mihomo-new.gz && gzip -dc /tmp/mihomo-new.gz > /tmp/mihomo-new && chmod +x /tmp/mihomo-new && /tmp/mihomo-new -v`;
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
            <p>内置官方核心、liuran001 核心，自动匹配本机架构或自定义下载链接</p>
          </div>
        </div>
        <span className="pill-badge pink mono">{currentCoreVer}</span>
      </div>

      {/* 当前运行内核与架构识别状态 */}
      <div className="panel-update-meta">
        <div className="update-meta-row">
          <span>当前运行内核</span>
          <div className="update-status-inline">
            <strong className="mono">{currentCoreVer}</strong>
            <span className="mini-tag">
              {isLiuranDetected ? '🌸 liuran001' : '🏛️ MetaCubeX'}
            </span>
            {isAlphaDetected && <span className="mini-tag">Alpha</span>}
          </div>
        </div>
        <div className="update-meta-row">
          <span>本地目标架构</span>
          <div className="update-status-inline">
            <strong className="mono">{ARCH_LABELS[effectiveArch]}</strong>
            <span className="mini-tag">
              {configuredArch === 'auto' ? '自动识别' : '手动锁定'}
            </span>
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
            <strong>自定义源 / 链接</strong>
            <span className="mini-tag mono">Custom</span>
          </div>
          <div className="core-source-repo mono">
            {settings.customCoreRepo || '任意 GitHub 仓库或直链'}
          </div>
          <small>支持自定义版本仓库检测与自定义 .gz / .zip 链接</small>
        </button>
      </div>

      {/* 本机架构、频道与强制覆盖设置 */}
      <div className="setting-list">
        <div className="setting-row">
          <div>
            <div className="setting-title">本机核心架构</div>
            <div className="setting-desc">
              {configuredArch === 'auto'
                ? `${detectedArchInfo.reason}（跨设备控制路由器时可手动指定）`
                : `已手动锁定为 ${ARCH_LABELS[effectiveArch]}`}
            </div>
          </div>
          <select
            className="anime-select"
            value={configuredArch}
            onChange={(e) => updateSettings({ coreArch: e.target.value as CoreArchId })}
          >
            {ARCH_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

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
              <label>自定义核心下载直链（.gz / .zip）</label>
              <input
                type="text"
                value={settings.customCoreDownloadUrl || ''}
                onChange={(e) => updateSettings({ customCoreDownloadUrl: e.target.value })}
                placeholder="https://github.com/.../mihomo-android-arm64-v8.gz"
              />
            </div>

            <div className="form-row">
              <div className="form-field">
                <label>自定义检测仓库（可选，owner/repo）</label>
                <input
                  type="text"
                  value={settings.customCoreRepo || ''}
                  onChange={(e) => updateSettings({ customCoreRepo: e.target.value })}
                  placeholder="例如：liuran001/mihomo"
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
                热更新时会附带 <code>POST /upgrade?url=...</code>；若标准内核固定了内置源地址，可直接点击下方「下载核心包」或「复制替换命令」快速换核。
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 版本检测结果与自动匹配的架构包 */}
      {checkResult && (
        <div className="panel-update-meta">
          {checkResult.error ? (
            <div className="probe-banner fail">
              <span>检测 {checkResult.repo} 失败：{checkResult.error}</span>
            </div>
          ) : (
            <>
              <div className="update-meta-row">
                <span>远程最新 ({checkResult.repo})</span>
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

              {/* 自动匹配的推荐架构包高亮卡（严格限制宽度防移动端溢出） */}
              {selectedAsset && (
                <div className="matched-asset-card">
                  <div className="matched-asset-head">
                    <span className="pill-badge cyan">
                      <Sparkles size={11} /> 已自动选定本机架构 ({ARCH_LABELS[effectiveArch]})
                    </span>
                    <span className="mini-tag mono">
                      {(selectedAsset.size / 1024 / 1024).toFixed(1)} MB
                    </span>
                  </div>
                  <div className="matched-asset-name mono" title={selectedAsset.name}>
                    {selectedAsset.name}
                  </div>
                </div>
              )}

              {/* 其他全部架构包默认折叠，展开后也严格限宽绝不撑破屏幕 */}
              {checkResult.assets.length > 0 && (
                <div className="core-assets-wrap">
                  <button
                    type="button"
                    className="assets-toggle-btn"
                    onClick={() => setShowAllAssets((v) => !v)}
                  >
                    <span>
                      {showAllAssets
                        ? '收起全部架构包列表'
                        : `切换其他架构安装包（共 ${checkResult.assets.length} 个）`}
                    </span>
                    {showAllAssets ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>

                  {showAllAssets && (
                    <div className="core-assets-list">
                      {checkResult.assets.map((asset) => {
                        const isPicked = selectedAsset?.name === asset.name;
                        return (
                          <button
                            key={asset.name}
                            type="button"
                            className={`core-asset-item ${isPicked ? 'active' : ''}`}
                            onClick={() => handlePickAsset(asset)}
                            title={asset.name}
                          >
                            <div className="core-asset-top">
                              <span className="core-asset-arch mono">
                                <Download size={12} /> {extractReadableArchTag(asset.name)}
                              </span>
                              <span className="mini-tag mono">
                                {(asset.size / 1024 / 1024).toFixed(1)} MB
                              </span>
                            </div>
                            <div className="core-asset-filename mono">{asset.name}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}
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
          <span>{upgrading ? '正在升级核心...' : '一键热更新核心'}</span>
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

        {effectiveDownloadUrl && (
          <>
            <a
              href={effectiveDownloadUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
              style={{ textDecoration: 'none' }}
            >
              <CloudDownload size={14} /> 下载选中包
            </a>
            <button type="button" className="btn-secondary" onClick={handleCopyReplaceScript}>
              <Terminal size={14} /> 复制替换命令
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(effectiveDownloadUrl);
                  notify('已复制选中核心下载链接', 'success');
                } catch {
                  notify('复制失败', 'warning');
                }
              }}
              title="复制下载链接"
            >
              <Copy size={14} />
            </button>
          </>
        )}

        {targetRepo && (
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
      </div>
    </section>
  );
};
