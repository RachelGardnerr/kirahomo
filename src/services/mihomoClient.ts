import type {
  BackendProfile,
  ConnectionsSnapshot,
  LogLevel,
  MemoryData,
  MihomoConfig,
  MihomoVersion,
  ProxiesResponse,
  ProxyProvidersResponse,
  RuleProvidersResponse,
  RulesResponse,
  TrafficData,
} from '../types/mihomo';
import { normalizeBaseUrl } from '../utils/format';

// 真实 Mihomo (Clash.Meta) External Controller HTTP + WebSocket 客户端

export class MihomoClient {
  private baseUrl: string;
  private secret: string;

  constructor(profile: BackendProfile) {
    this.baseUrl = normalizeBaseUrl(profile);
    this.secret = profile.secret.trim();
  }

  private getHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...extra,
    };
    if (this.secret) {
      headers.Authorization = `Bearer ${this.secret}`;
    }
    return headers;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: this.getHeaders(init?.headers as Record<string, string> | undefined),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${errText || res.statusText}`);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    const text = await res.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  }

  public getWsUrl(path: string, params?: Record<string, string>): string {
    const wsBase = this.baseUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    const url = new URL(`${wsBase}${path}`);
    if (this.secret) {
      url.searchParams.set('token', this.secret);
    }
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        url.searchParams.set(k, v);
      }
    }
    return url.toString();
  }

  // 基础信息
  public getVersion(): Promise<MihomoVersion> {
    return this.request<MihomoVersion>('/version');
  }

  // 代理与策略组
  public getProxies(): Promise<ProxiesResponse> {
    return this.request<ProxiesResponse>('/proxies');
  }

  public selectProxy(groupName: string, proxyName: string): Promise<void> {
    return this.request<void>(`/proxies/${encodeURIComponent(groupName)}`, {
      method: 'PUT',
      body: JSON.stringify({ name: proxyName }),
    });
  }

  public async testProxyDelay(
    proxyName: string,
    testUrl: string,
    timeout = 5000
  ): Promise<{ delay: number }> {
    const params = new URLSearchParams({
      url: testUrl,
      timeout: String(timeout),
    });
    return this.request<{ delay: number }>(
      `/proxies/${encodeURIComponent(proxyName)}/delay?${params.toString()}`
    );
  }

  public async testGroupDelay(
    groupName: string,
    testUrl: string,
    timeout = 5000
  ): Promise<Record<string, number>> {
    const params = new URLSearchParams({
      url: testUrl,
      timeout: String(timeout),
    });
    return this.request<Record<string, number>>(
      `/group/${encodeURIComponent(groupName)}/delay?${params.toString()}`
    );
  }

  // 代理集合 (Providers)
  public getProxyProviders(): Promise<ProxyProvidersResponse> {
    return this.request<ProxyProvidersResponse>('/providers/proxies');
  }

  public updateProxyProvider(providerName: string): Promise<void> {
    return this.request<void>(`/providers/proxies/${encodeURIComponent(providerName)}`, {
      method: 'PUT',
    });
  }

  public healthCheckProxyProvider(providerName: string): Promise<void> {
    return this.request<void>(
      `/providers/proxies/${encodeURIComponent(providerName)}/healthcheck`
    );
  }

  // 规则与规则集合
  public getRules(): Promise<RulesResponse> {
    return this.request<RulesResponse>('/rules');
  }

  public getRuleProviders(): Promise<RuleProvidersResponse> {
    return this.request<RuleProvidersResponse>('/providers/rules');
  }

  public updateRuleProvider(providerName: string): Promise<void> {
    return this.request<void>(`/providers/rules/${encodeURIComponent(providerName)}`, {
      method: 'PUT',
    });
  }

  // 连接管理
  public getConnections(): Promise<ConnectionsSnapshot> {
    return this.request<ConnectionsSnapshot>('/connections');
  }

  public closeConnection(id: string): Promise<void> {
    return this.request<void>(`/connections/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  public closeAllConnections(): Promise<void> {
    return this.request<void>('/connections', {
      method: 'DELETE',
    });
  }

  // 配置管理
  public getConfigs(): Promise<MihomoConfig> {
    return this.request<MihomoConfig>('/configs');
  }

  public patchConfigs(patch: Partial<MihomoConfig>): Promise<void> {
    return this.request<void>('/configs', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  public reloadConfigs(force = true): Promise<void> {
    return this.request<void>(`/configs?force=${force}`, {
      method: 'PUT',
      body: JSON.stringify({ path: '', payload: '' }),
    });
  }

  public flushFakeIpCache(): Promise<void> {
    return this.request<void>('/cache/fakeip/flush', { method: 'POST' });
  }

  public flushDnsCache(): Promise<void> {
    return this.request<void>('/cache/dns/flush', { method: 'POST' });
  }

  public restartCore(): Promise<void> {
    return this.request<void>('/restart', { method: 'POST' });
  }

  public upgradeGeo(): Promise<void> {
    return this.request<void>('/configs/geo', { method: 'POST' });
  }

  public upgradeUI(): Promise<void> {
    return this.request<void>('/upgrade/ui', { method: 'POST' });
  }

  public upgradeCore(options?: {
    channel?: 'auto' | 'release' | 'alpha';
    force?: boolean;
    customUrl?: string;
  }): Promise<void> {
    const params = new URLSearchParams();
    if (options?.channel && options.channel !== 'auto') {
      params.set('channel', options.channel);
    }
    if (options?.force) {
      params.set('force', 'true');
    }
    const cleanUrl = options?.customUrl?.trim();
    if (cleanUrl) {
      params.set('url', cleanUrl);
    }
    const query = params.toString();
    const path = query ? `/upgrade?${query}` : '/upgrade';
    return this.request<void>(path, {
      method: 'POST',
      body: JSON.stringify(
        cleanUrl
          ? { path: cleanUrl, payload: cleanUrl, url: cleanUrl }
          : { path: '', payload: '' }
      ),
    });
  }

  // WebSocket 实时订阅
  public subscribeTraffic(onData: (data: TrafficData) => void, onError?: () => void): () => void {
    const ws = new WebSocket(this.getWsUrl('/traffic'));
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as TrafficData;
        onData(parsed);
      } catch {
        // 忽略无效帧
      }
    };
    ws.onerror = () => onError?.();
    return () => ws.close();
  }

  public subscribeMemory(onData: (data: MemoryData) => void, onError?: () => void): () => void {
    const ws = new WebSocket(this.getWsUrl('/memory'));
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as MemoryData;
        onData(parsed);
      } catch {
        // 忽略无效帧
      }
    };
    ws.onerror = () => onError?.();
    return () => ws.close();
  }

  public subscribeConnections(
    onData: (data: ConnectionsSnapshot) => void,
    onError?: () => void
  ): () => void {
    const ws = new WebSocket(this.getWsUrl('/connections'));
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as ConnectionsSnapshot;
        onData(parsed);
      } catch {
        // 忽略无效帧
      }
    };
    ws.onerror = () => onError?.();
    return () => ws.close();
  }

  public subscribeLogs(
    level: LogLevel,
    onData: (data: { type: 'debug' | 'info' | 'warning' | 'error'; payload: string }) => void,
    onError?: () => void
  ): () => void {
    const ws = new WebSocket(this.getWsUrl('/logs', { level }));
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as {
          type: 'debug' | 'info' | 'warning' | 'error';
          payload: string;
        };
        onData(parsed);
      } catch {
        // 忽略无效帧
      }
    };
    ws.onerror = () => onError?.();
    return () => ws.close();
  }
}
