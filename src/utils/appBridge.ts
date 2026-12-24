// Android 独立客户端壳层桥接与版本检测工具

export interface KiraNativeAppBridge {
  isAndroidApp?: () => boolean;
  getAppVersionName?: () => string;
  getAppVersionCode?: () => number;
  getPackageName?: () => string;
  isDownloading?: () => boolean;
  downloadAndInstallApk?: (url: string, fileName: string) => boolean;
  openUrl?: (url: string) => boolean;
}

export interface AppUpdateProgressEvent {
  state: 'downloading' | 'installing' | 'permission' | 'error';
  progress?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
}

export interface RemoteAppReleaseInfo {
  tag: string;
  date: string;
  htmlUrl: string;
  apkName?: string;
  apkUrl?: string;
  apkSize?: number;
  notes?: string;
}

declare global {
  interface Window {
    KiraNativeApp?: KiraNativeAppBridge;
    __kiraAppUpdateCallback?: (evt: AppUpdateProgressEvent) => void;
  }
}

export function isKiraAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.KiraNativeApp?.isAndroidApp?.()) return true;
    // 兼容旧版 APK 壳层（已注入 KiraNativeTTS 桥接）
    if (typeof window.KiraNativeTTS !== 'undefined') return true;
  } catch {
    // ignore
  }
  return false;
}

export function hasNativeApkInstaller(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return typeof window.KiraNativeApp?.downloadAndInstallApk === 'function';
  } catch {
    return false;
  }
}

export function getInstalledAppVersion(fallbackVersion: string): string {
  if (typeof window !== 'undefined') {
    try {
      const nativeVer = window.KiraNativeApp?.getAppVersionName?.();
      if (nativeVer && nativeVer.trim()) {
        return nativeVer.trim().replace(/^v/i, '');
      }
    } catch {
      // ignore
    }
  }
  return fallbackVersion.replace(/^v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const parse = (ver: string) =>
    ver
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) ? n : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function applyGithubMirrorUrl(rawUrl: string, mirrorPrefix?: string): string {
  const url = (rawUrl || '').trim();
  const prefix = (mirrorPrefix || '').trim();
  if (!url || !prefix) return url;
  if (!/^https:\/\/github\.com\//i.test(url)) return url;
  const normalized = prefix.endsWith('/') ? prefix : `${prefix}/`;
  return `${normalized}${url}`;
}

export async function fetchLatestAppRelease(repo: string): Promise<RemoteAppReleaseInfo> {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(`GitHub API 返回 HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    tag_name?: string;
    published_at?: string;
    html_url?: string;
    body?: string;
    assets?: Array<{
      name?: string;
      size?: number;
      browser_download_url?: string;
    }>;
  };
  const tag = (data.tag_name || '').trim();
  if (!tag) {
    throw new Error('未获取到有效 Release 版本号');
  }
  const assets = Array.isArray(data.assets) ? data.assets : [];
  const apkAsset = assets.find((a) => /\.apk$/i.test(a.name || ''));
  return {
    tag,
    date: data.published_at || '',
    htmlUrl: data.html_url || `https://github.com/${repo}/releases/tag/${tag}`,
    apkName: apkAsset?.name,
    apkUrl: apkAsset?.browser_download_url,
    apkSize: apkAsset?.size,
    notes: data.body || '',
  };
}

export function openExternalUrl(url: string): void {
  const target = (url || '').trim();
  if (!target || typeof window === 'undefined') return;
  try {
    if (window.KiraNativeApp?.openUrl?.(target)) {
      return;
    }
  } catch {
    // ignore
  }
  window.open(target, '_blank', 'noopener,noreferrer');
}
