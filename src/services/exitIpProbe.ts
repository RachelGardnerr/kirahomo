import { getKiraBoxDaemonBaseUrl, isEmbeddedInKiraBox } from '../utils/appBridge';

export interface ExitIpEntry {
  ok: boolean;
  ip: string | null;
  location: string | null;
  isp: string | null;
  countryCode: string | null;
  source: string;
  latencyMs: number | null;
  error: string | null;
}

export interface ExitIpResult {
  checkedAt: string;
  viaKiraBoxDaemon: boolean;
  domestic: ExitIpEntry;
  overseas: ExitIpEntry;
}

/**
 * 严格校验是否为真实公网 IP，拦截 Mihomo Fake-IP (198.18.0.0/15)、回环地址、内网保留段与 CGNAT。
 */
export function isPublicIp(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const ip = raw.trim();
  if (!ip) return false;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    const octets = v4.slice(1).map((n) => Number(n));
    if (octets.some((n) => n < 0 || n > 255)) return false;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    // 拦截 Mihomo Fake-IP 198.18.0.0/15
    if (a === 198 && (b === 18 || b === 19)) return false;
    return true;
  }
  if (ip.includes(':')) {
    const low = ip.toLowerCase();
    if (
      low === '::' ||
      low === '::1' ||
      low.startsWith('fe80:') ||
      low.startsWith('fc') ||
      low.startsWith('fd')
    ) {
      return false;
    }
    return true;
  }
  return false;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 4500
): Promise<{ resp: Response; latencyMs: number }> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const resp = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return { resp, latencyMs: Math.round(performance.now() - t0) };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 4500
): Promise<{ data: T; latencyMs: number }> {
  const { resp, latencyMs } = await fetchWithTimeout(url, timeoutMs);
  const data = (await resp.json()) as T;
  return { data, latencyMs };
}

function parseCloudflareTrace(text: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0) {
      map[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
  return map;
}

function joinParts(parts: Array<string | null | undefined>): string | null {
  const deduped: string[] = [];
  for (const raw of parts) {
    const val = (raw || '').trim();
    if (!val || val === '-' || val === '0') continue;
    if (deduped[deduped.length - 1] !== val) {
      deduped.push(val);
    }
  }
  return deduped.length > 0 ? deduped.join(' ') : null;
}

async function enrichIpGeoViaIpInfo(ip: string): Promise<{
  location: string | null;
  isp: string | null;
  countryCode: string | null;
} | null> {
  try {
    const { data } = await fetchJsonWithTimeout<{
      country?: string;
      region?: string;
      city?: string;
      org?: string;
    }>(`https://ipinfo.io/${encodeURIComponent(ip)}/json`, 3200);
    return {
      location: joinParts([data.country, data.region, data.city]),
      isp: data.org?.replace(/^AS\d+\s+/i, '').trim() || null,
      countryCode: data.country?.toUpperCase() || null,
    };
  } catch {
    return null;
  }
}

function sanitizeEntry(entry: ExitIpEntry, label: string): ExitIpEntry {
  if (entry.ok && isPublicIp(entry.ip)) {
    return { ...entry, ip: entry.ip.trim() };
  }
  if (entry.ip && !isPublicIp(entry.ip)) {
    return {
      ...entry,
      ok: false,
      ip: null,
      error: `${label}返回了非公网/Fake-IP (${entry.ip})，已过滤`,
    };
  }
  return {
    ...entry,
    ok: false,
    ip: null,
  };
}

async function tryKiraBoxDaemonProbe(): Promise<ExitIpResult | null> {
  if (!isEmbeddedInKiraBox()) return null;
  const baseUrl = getKiraBoxDaemonBaseUrl();
  try {
    const { data } = await fetchJsonWithTimeout<{
      ok?: boolean;
      checked_at?: string;
      domestic?: {
        ok?: boolean;
        ip?: string | null;
        location?: string | null;
        isp?: string | null;
        country_code?: string | null;
        source?: string;
        latency_ms?: number | null;
        error?: string | null;
      };
      overseas?: {
        ok?: boolean;
        ip?: string | null;
        location?: string | null;
        isp?: string | null;
        country_code?: string | null;
        source?: string;
        latency_ms?: number | null;
        error?: string | null;
      };
    }>(`${baseUrl}/api/network/exit-ip?_t=${Date.now()}`, 10000);

    if (!data?.domestic || !data?.overseas) return null;
    return {
      checkedAt: data.checked_at || new Date().toISOString(),
      viaKiraBoxDaemon: true,
      domestic: sanitizeEntry(
        {
          ok: Boolean(data.domestic.ok),
          ip: data.domestic.ip ?? null,
          location: data.domestic.location ?? null,
          isp: data.domestic.isp ?? null,
          countryCode: data.domestic.country_code ?? null,
          source: data.domestic.source || 'kiraboxd',
          latencyMs: data.domestic.latency_ms ?? null,
          error: data.domestic.error ?? null,
        },
        '国内出口'
      ),
      overseas: sanitizeEntry(
        {
          ok: Boolean(data.overseas.ok),
          ip: data.overseas.ip ?? null,
          location: data.overseas.location ?? null,
          isp: data.overseas.isp ?? null,
          countryCode: data.overseas.country_code ?? null,
          source: data.overseas.source || 'kiraboxd',
          latencyMs: data.overseas.latency_ms ?? null,
          error: data.overseas.error ?? null,
        },
        '海外出口'
      ),
    };
  } catch {
    return null;
  }
}

async function racePrioritized(
  tasks: Array<() => Promise<ExitIpEntry | null>>,
  fallback: ExitIpEntry
): Promise<ExitIpEntry> {
  const pending = tasks.map((fn) => fn().catch(() => null));
  for (const promise of pending) {
    const res = await promise;
    if (res && res.ok && isPublicIp(res.ip)) {
      return res;
    }
  }
  return fallback;
}

/**
 * 浏览器端国内直连出口探测：并发竞速中国国内可直连且支持 CORS 的接口，
 * 不再回退至海外域名 (如 ip.sb)，避免在代理规则模式下误显示代理出口 IP。
 */
async function probeDomesticBrowser(): Promise<ExitIpEntry> {
  return racePrioritized(
    [
      async () => {
        const { data, latencyMs } = await fetchJsonWithTimeout<{
          data?: { myip?: string; country?: string; local?: string };
        }>('https://ip.zxinc.org/api.php?type=json', 4200);
        const ip = data?.data?.myip;
        if (!isPublicIp(ip)) return null;
        const country = (data?.data?.country || '').trim();
        const local = (data?.data?.local || '').trim();
        return {
          ok: true,
          ip: ip.trim(),
          location: country || null,
          isp: local && local !== 'CZ88.NET' ? local : null,
          countryCode: country.includes('中国') ? 'CN' : null,
          source: 'zxinc.org',
          latencyMs,
          error: null,
        };
      },
      async () => {
        const { resp, latencyMs } = await fetchWithTimeout(
          'https://www.cloudflare-cn.com/cdn-cgi/trace',
          4200
        );
        const parsed = parseCloudflareTrace(await resp.text());
        if (!isPublicIp(parsed.ip)) return null;
        const geo = await enrichIpGeoViaIpInfo(parsed.ip);
        return {
          ok: true,
          ip: parsed.ip.trim(),
          location: geo?.location || parsed.loc || null,
          isp: geo?.isp || (parsed.colo ? `Cloudflare ${parsed.colo}` : null),
          countryCode: geo?.countryCode || parsed.loc?.toUpperCase() || null,
          source: 'cloudflare-cn',
          latencyMs,
          error: null,
        };
      },
      async () => {
        const { resp, latencyMs } = await fetchWithTimeout(
          'https://www.qualcomm.cn/cdn-cgi/trace',
          4200
        );
        const parsed = parseCloudflareTrace(await resp.text());
        if (!isPublicIp(parsed.ip)) return null;
        const geo = await enrichIpGeoViaIpInfo(parsed.ip);
        return {
          ok: true,
          ip: parsed.ip.trim(),
          location: geo?.location || parsed.loc || null,
          isp: geo?.isp || null,
          countryCode: geo?.countryCode || parsed.loc?.toUpperCase() || null,
          source: 'qualcomm.cn',
          latencyMs,
          error: null,
        };
      },
    ],
    {
      ok: false,
      ip: null,
      location: null,
      isp: null,
      countryCode: null,
      source: 'domestic',
      latencyMs: null,
      error: '国内直连探测超时或受限',
    }
  );
}

async function probeOverseasBrowser(): Promise<ExitIpEntry> {
  return racePrioritized(
    [
      async () => {
        const { data, latencyMs } = await fetchJsonWithTimeout<{
          ip?: string;
          country?: string;
          city?: string;
          aso?: string;
          cc?: string;
        }>('https://v4.ident.me/json', 4500);
        if (!isPublicIp(data?.ip)) return null;
        return {
          ok: true,
          ip: data.ip.trim(),
          location: joinParts([data.country, data.city]),
          isp: data.aso?.trim() || null,
          countryCode: data.cc?.toUpperCase() || null,
          source: 'ident.me',
          latencyMs,
          error: null,
        };
      },
      async () => {
        const { data, latencyMs } = await fetchJsonWithTimeout<{
          ip?: string;
          country?: string;
          region?: string;
          city?: string;
          organization_name?: string;
          organization?: string;
          country_code?: string;
        }>('https://get.geojs.io/v1/ip/geo.json', 4500);
        if (!isPublicIp(data?.ip)) return null;
        return {
          ok: true,
          ip: data.ip.trim(),
          location: joinParts([data.country, data.region, data.city]),
          isp: (data.organization_name || data.organization || '').trim() || null,
          countryCode: data.country_code?.toUpperCase() || null,
          source: 'geojs.io',
          latencyMs,
          error: null,
        };
      },
      async () => {
        const { data, latencyMs } = await fetchJsonWithTimeout<{
          ip?: string;
          country?: string;
          region?: string;
          city?: string;
          org?: string;
        }>('https://ipinfo.io/json', 4500);
        if (!isPublicIp(data?.ip)) return null;
        return {
          ok: true,
          ip: data.ip.trim(),
          location: joinParts([data.country, data.region, data.city]),
          isp: data.org?.replace(/^AS\d+\s+/i, '').trim() || null,
          countryCode: data.country?.toUpperCase() || null,
          source: 'ipinfo.io',
          latencyMs,
          error: null,
        };
      },
      async () => {
        const { data, latencyMs } = await fetchJsonWithTimeout<{
          ip?: string;
          country?: string;
          region?: string;
          city?: string;
          isp?: string;
          organization?: string;
          country_code?: string;
        }>('https://api.ip.sb/geoip', 4500);
        if (!isPublicIp(data?.ip)) return null;
        return {
          ok: true,
          ip: data.ip.trim(),
          location: joinParts([data.country, data.region, data.city]),
          isp: (data.isp || data.organization || '').trim() || null,
          countryCode: data.country_code?.toUpperCase() || null,
          source: 'ip.sb',
          latencyMs,
          error: null,
        };
      },
      async () => {
        const { resp, latencyMs } = await fetchWithTimeout(
          'https://api.cloudflare.com/cdn-cgi/trace',
          4500
        );
        const parsed = parseCloudflareTrace(await resp.text());
        if (!isPublicIp(parsed.ip)) return null;
        return {
          ok: true,
          ip: parsed.ip.trim(),
          location: parsed.loc || null,
          isp: parsed.colo ? `Cloudflare ${parsed.colo}` : null,
          countryCode: parsed.loc?.toUpperCase() || null,
          source: 'cloudflare',
          latencyMs,
          error: null,
        };
      },
    ],
    {
      ok: false,
      ip: null,
      location: null,
      isp: null,
      countryCode: null,
      source: 'overseas',
      latencyMs: null,
      error: '海外代理出口探测超时或不可达',
    }
  );
}

export async function probeDualExitIps(): Promise<ExitIpResult> {
  const daemonReport = await tryKiraBoxDaemonProbe();
  if (daemonReport) {
    // 若守护进程某一侧失败或返回非公网 IP，自动用浏览器直连探测兜底该侧
    const needDomFallback = !daemonReport.domestic.ok;
    const needOverFallback = !daemonReport.overseas.ok;
    if (!needDomFallback && !needOverFallback) {
      return daemonReport;
    }
    const [domFallback, overFallback] = await Promise.all([
      needDomFallback ? probeDomesticBrowser() : Promise.resolve(daemonReport.domestic),
      needOverFallback ? probeOverseasBrowser() : Promise.resolve(daemonReport.overseas),
    ]);
    return {
      checkedAt: new Date().toISOString(),
      viaKiraBoxDaemon: true,
      domestic: domFallback.ok ? domFallback : daemonReport.domestic,
      overseas: overFallback.ok ? overFallback : daemonReport.overseas,
    };
  }

  const [domestic, overseas] = await Promise.all([
    probeDomesticBrowser(),
    probeOverseasBrowser(),
  ]);

  return {
    checkedAt: new Date().toISOString(),
    viaKiraBoxDaemon: false,
    domestic,
    overseas,
  };
}
