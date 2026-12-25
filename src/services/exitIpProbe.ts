import { isEmbeddedInKiraBox } from '../utils/appBridge';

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

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<{ resp: Response; latencyMs: number }> {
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

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<{ data: T; latencyMs: number }> {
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
    }>(`https://ipinfo.io/${encodeURIComponent(ip)}/json`, 3500);
    return {
      location: joinParts([data.country, data.region, data.city]),
      isp: data.org?.replace(/^AS\d+\s+/i, '').trim() || null,
      countryCode: data.country?.toUpperCase() || null,
    };
  } catch {
    return null;
  }
}

async function tryKiraBoxDaemonProbe(): Promise<ExitIpResult | null> {
  if (!isEmbeddedInKiraBox()) return null;
  const baseUrl = window.KiraBoxNative?.getDaemonBaseUrl?.() || 'http://127.0.0.1:19090';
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
    }>(`${baseUrl.replace(/\/$/, '')}/api/network/exit-ip`, 7000);

    if (!data?.domestic || !data?.overseas) return null;
    return {
      checkedAt: data.checked_at || new Date().toISOString(),
      viaKiraBoxDaemon: true,
      domestic: {
        ok: Boolean(data.domestic.ok),
        ip: data.domestic.ip ?? null,
        location: data.domestic.location ?? null,
        isp: data.domestic.isp ?? null,
        countryCode: data.domestic.country_code ?? null,
        source: data.domestic.source || 'kiraboxd',
        latencyMs: data.domestic.latency_ms ?? null,
        error: data.domestic.error ?? null,
      },
      overseas: {
        ok: Boolean(data.overseas.ok),
        ip: data.overseas.ip ?? null,
        location: data.overseas.location ?? null,
        isp: data.overseas.isp ?? null,
        countryCode: data.overseas.country_code ?? null,
        source: data.overseas.source || 'kiraboxd',
        latencyMs: data.overseas.latency_ms ?? null,
        error: data.overseas.error ?? null,
      },
    };
  } catch {
    return null;
  }
}

async function probeDomesticBrowser(): Promise<ExitIpEntry> {
  // 1. qualcomm.cn/cdn-cgi/trace: .cn domain (always DIRECT under Mihomo CN rules) + Access-Control-Allow-Origin: *
  try {
    const { resp, latencyMs } = await fetchWithTimeout('https://www.qualcomm.cn/cdn-cgi/trace');
    const parsed = parseCloudflareTrace(await resp.text());
    if (parsed.ip) {
      const geo = await enrichIpGeoViaIpInfo(parsed.ip);
      return {
        ok: true,
        ip: parsed.ip,
        location: geo?.location || parsed.loc || null,
        isp: geo?.isp || null,
        countryCode: geo?.countryCode || parsed.loc?.toUpperCase() || null,
        source: 'qualcomm.cn',
        latencyMs,
        error: null,
      };
    }
  } catch {
    // fallback
  }

  // 2. api-ipv4.ip.sb/geoip (CORS *)
  try {
    const { data, latencyMs } = await fetchJsonWithTimeout<{
      ip?: string;
      country?: string;
      region?: string;
      city?: string;
      isp?: string;
      organization?: string;
      country_code?: string;
    }>('https://api-ipv4.ip.sb/geoip');
    if (data?.ip) {
      return {
        ok: true,
        ip: String(data.ip).trim(),
        location: joinParts([data.country, data.region, data.city]),
        isp: (data.isp || data.organization || '').trim() || null,
        countryCode: data.country_code?.toUpperCase() || null,
        source: 'ip.sb (v4)',
        latencyMs,
        error: null,
      };
    }
  } catch {
    // fallback
  }

  return {
    ok: false,
    ip: null,
    location: null,
    isp: null,
    countryCode: null,
    source: 'domestic',
    latencyMs: null,
    error: '国内直连探测超时或受限',
  };
}

async function probeOverseasBrowser(): Promise<ExitIpEntry> {
  // 1. api.ip.sb/geoip (CORS *)
  try {
    const { data, latencyMs } = await fetchJsonWithTimeout<{
      ip?: string;
      country?: string;
      region?: string;
      city?: string;
      isp?: string;
      organization?: string;
      country_code?: string;
    }>('https://api.ip.sb/geoip');
    if (data?.ip) {
      return {
        ok: true,
        ip: String(data.ip).trim(),
        location: joinParts([data.country, data.region, data.city]),
        isp: (data.isp || data.organization || '').trim() || null,
        countryCode: data.country_code?.toUpperCase() || null,
        source: 'ip.sb',
        latencyMs,
        error: null,
      };
    }
  } catch {
    // fallback
  }

  // 2. ipinfo.io/json (CORS *)
  try {
    const { data, latencyMs } = await fetchJsonWithTimeout<{
      ip?: string;
      country?: string;
      region?: string;
      city?: string;
      org?: string;
    }>('https://ipinfo.io/json');
    if (data?.ip) {
      return {
        ok: true,
        ip: String(data.ip).trim(),
        location: joinParts([data.country, data.region, data.city]),
        isp: data.org?.replace(/^AS\d+\s+/i, '').trim() || null,
        countryCode: data.country?.toUpperCase() || null,
        source: 'ipinfo.io',
        latencyMs,
        error: null,
      };
    }
  } catch {
    // fallback
  }

  // 3. cloudflare.com/cdn-cgi/trace (CORS *)
  try {
    const { resp, latencyMs } = await fetchWithTimeout('https://www.cloudflare.com/cdn-cgi/trace');
    const parsed = parseCloudflareTrace(await resp.text());
    if (parsed.ip) {
      return {
        ok: true,
        ip: parsed.ip,
        location: parsed.loc || null,
        isp: parsed.colo ? `Cloudflare ${parsed.colo}` : null,
        countryCode: parsed.loc?.toUpperCase() || null,
        source: 'cloudflare',
        latencyMs,
        error: null,
      };
    }
  } catch {
    // fallback
  }

  // 4. api.ipify.org (CORS *)
  try {
    const { data, latencyMs } = await fetchJsonWithTimeout<{ ip?: string }>(
      'https://api.ipify.org?format=json'
    );
    if (data?.ip) {
      return {
        ok: true,
        ip: String(data.ip).trim(),
        location: null,
        isp: null,
        countryCode: null,
        source: 'ipify',
        latencyMs,
        error: null,
      };
    }
  } catch {
    // fallback
  }

  return {
    ok: false,
    ip: null,
    location: null,
    isp: null,
    countryCode: null,
    source: 'overseas',
    latencyMs: null,
    error: '海外代理出口探测超时或不可达',
  };
}

export async function probeDualExitIps(): Promise<ExitIpResult> {
  const daemonReport = await tryKiraBoxDaemonProbe();
  if (daemonReport) return daemonReport;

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
