// 宿主桥接与版本比较工具（支持浏览器与 KiraBox 内置 WebUI 环境）

declare global {
  interface Window {
    KiraBoxNative?: {
      isAndroidApp?: () => boolean;
      openExternalUrl?: (url: string) => boolean;
      getDaemonBaseUrl?: () => string;
    };
    __kiraEmbeddedHost?: string;
  }
}

export function isEmbeddedInKiraBox(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (typeof window.KiraBoxNative !== 'undefined') return true;
    if (window.__kiraEmbeddedHost === 'kirabox') return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('embed') === 'kirabox') return true;
  } catch {
    // ignore
  }
  return false;
}

export function getKiraBoxDaemonBaseUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const nativeUrl = window.KiraBoxNative?.getDaemonBaseUrl?.();
      if (nativeUrl && nativeUrl.trim()) {
        return nativeUrl.trim().replace(/\/$/, '');
      }
      const params = new URLSearchParams(window.location.search);
      const queryDaemon = params.get('daemon_url')?.trim();
      if (queryDaemon && /^https?:\/\//i.test(queryDaemon)) {
        return queryDaemon.replace(/\/$/, '');
      }
    } catch {
      // ignore
    }
  }
  return 'http://127.0.0.1:19090';
}

export function getEmbeddedRoutingModeHint(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const mode = new URLSearchParams(window.location.search).get('routing_mode')?.trim();
    return mode || null;
  } catch {
    return null;
  }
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

export function openExternalUrl(url: string): void {
  const target = (url || '').trim();
  if (!target || typeof window === 'undefined') return;
  try {
    if (window.KiraBoxNative?.openExternalUrl?.(target)) {
      return;
    }
    if (isEmbeddedInKiraBox() && window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'kira-open-url', url: target }, '*');
      return;
    }
  } catch {
    // ignore
  }
  window.open(target, '_blank', 'noopener,noreferrer');
}
