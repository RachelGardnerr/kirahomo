import type { BackendProfile, MihomoVersion, ProxyDelayHistory, ProxyItem, ProxyProvider } from '../types/mihomo';

// 格式化与二次元风格辅助函数

export function getCommanderName(name?: string): string {
  const cleaned = (name || '').trim();
  return cleaned || '指挥官';
}

// 将默认的「本地 Mihomo 内核」后端名称动态显示为当前实际运行的核心版本
export function formatCoreDisplayLabel(
  profile: BackendProfile,
  version: MihomoVersion | null
): string {
  const rawVer = version?.version?.trim();
  if (!rawVer) return profile.name;
  const verLabel = /^mihomo\b/i.test(rawVer) ? rawVer : `Mihomo ${rawVer}`;
  if (profile.isDemo) {
    return `✨ ${verLabel} (演示)`;
  }
  if (profile.id === 'local-default' || profile.name.includes('本地 Mihomo 内核')) {
    return `🏠 ${verLabel}`;
  }
  return `${profile.name} · ${rawVer}`;
}

export function isValidTimestamp(iso?: string): boolean {
  if (!iso) return false;
  if (iso.startsWith('0001-01-01')) return false;
  const time = new Date(iso).getTime();
  // 排除 Go 零值时间或早于 2000 年的无效时间戳
  return Number.isFinite(time) && time > 946_684_800_000;
}

// 过滤 Mihomo 自动生成的 Compatible 兼容代理组，只保留真正的外部订阅 (HTTP / File)
export function isRealSubscriptionProvider(provider: ProxyProvider): boolean {
  const vehicle = (provider.vehicleType || '').toLowerCase();
  const hasSubInfo =
    Boolean(provider.subscriptionInfo) &&
    ((provider.subscriptionInfo?.Total ?? 0) > 0 ||
      (provider.subscriptionInfo?.Upload ?? 0) > 0 ||
      (provider.subscriptionInfo?.Download ?? 0) > 0 ||
      (provider.subscriptionInfo?.Expire ?? 0) > 0);
  if (hasSubInfo) return true;
  if (vehicle === 'compatible' || vehicle === 'inline') return false;
  return vehicle === 'http' || vehicle === 'file' || isValidTimestamp(provider.updatedAt);
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatSpeed(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec, 1)}/s`;
}

export function formatDuration(startIso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(startIso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${remMins}m`;
}

export function formatRelativeTime(iso?: string): string {
  if (!isValidTimestamp(iso)) return '本地内置';
  const diff = Date.now() - new Date(iso!).getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return `${Math.floor(diff / 86_400_000)} 天前`;
}

export function formatExpireDate(unixSeconds?: number): string {
  if (!unixSeconds || unixSeconds <= 0) return '长期有效';
  const date = new Date(unixSeconds * 1000);
  if (date.getFullYear() < 2000) return '长期有效';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatRemainingDays(unixSeconds?: number): string | null {
  if (!unixSeconds || unixSeconds <= 0) return null;
  const diffDays = Math.ceil((unixSeconds * 1000 - Date.now()) / 86_400_000);
  if (diffDays < 0) return '已到期';
  if (diffDays === 0) return '今日到期';
  return `剩余 ${diffDays} 天`;
}

function getLastHistoryEntry(history?: ProxyDelayHistory[]): { timeMs: number; delay: number } | null {
  if (!history || history.length === 0) return null;
  const last = history[history.length - 1];
  if (typeof last.delay !== 'number') return null;
  const parsed = last.time ? Date.parse(last.time) : 0;
  return {
    timeMs: Number.isFinite(parsed) ? parsed : 0,
    delay: last.delay,
  };
}

export function getLatestDelay(history?: { delay: number }[]): number | null {
  if (!history || history.length === 0) return null;
  const last = history[history.length - 1];
  return typeof last.delay === 'number' ? last.delay : null;
}

// 兼容 Mihomo extra[testUrl].history 与 history 字段，优先取时间戳最新的延迟记录
export function getProxyLatestDelay(item?: ProxyItem | null, preferredUrl?: string): number | null {
  if (!item) return null;
  const baseEntry = getLastHistoryEntry(item.history);
  const cleanUrl = (preferredUrl || '').trim();
  const preferredEntry =
    cleanUrl && item.extra?.[cleanUrl]?.history
      ? getLastHistoryEntry(item.extra[cleanUrl].history)
      : null;

  if (preferredEntry && baseEntry) {
    return preferredEntry.timeMs >= baseEntry.timeMs ? preferredEntry.delay : baseEntry.delay;
  }
  if (preferredEntry) return preferredEntry.delay;
  if (baseEntry) return baseEntry.delay;

  if (item.extra) {
    let newest: { timeMs: number; delay: number } | null = null;
    for (const bucket of Object.values(item.extra)) {
      const entry = getLastHistoryEntry(bucket?.history);
      if (entry && (!newest || entry.timeMs >= newest.timeMs)) {
        newest = entry;
      }
    }
    if (newest) return newest.delay;
  }
  return null;
}

// 解析策略组当前生效节点的延迟（支持嵌套策略组链并避免空 history 阻断回退）
export function getGroupCurrentDelay(
  proxies: Record<string, ProxyItem>,
  group?: ProxyItem | null,
  preferredUrl?: string
): number | null {
  if (!group) return null;
  const visited = new Set<string>([group.name]);
  let cursor: ProxyItem | undefined = group;
  for (let depth = 0; depth < 8; depth += 1) {
    const nextName: string | undefined = cursor?.now;
    if (!nextName || visited.has(nextName)) break;
    visited.add(nextName);
    const nextItem: ProxyItem | undefined = proxies[nextName];
    if (!nextItem) break;
    const nextDelay = getProxyLatestDelay(nextItem, preferredUrl);
    if (nextDelay !== null) return nextDelay;
    if (isProxyGroupType(nextItem.type)) {
      cursor = nextItem;
      continue;
    }
    break;
  }
  return getProxyLatestDelay(group, preferredUrl);
}

// 合并 GET /proxies 与 GET /providers/proxies（兼容 Mihomo v1.19.28+ 不再把 provider 节点混入 /proxies 的变更）
export function mergeProxiesWithProviders(
  rawProxies: Record<string, ProxyItem>,
  rawProviders: Record<string, ProxyProvider>
): Record<string, ProxyItem> {
  const merged: Record<string, ProxyItem> = {};
  for (const [name, item] of Object.entries(rawProxies || {})) {
    merged[name] = {
      ...item,
      history: Array.isArray(item.history) ? item.history : [],
      providerName: item.providerName || item['provider-name'],
    };
  }

  const providers = Object.values(rawProviders || {});
  const nonCompatibleProviders = providers.filter(
    (p) => (p.vehicleType || '').toLowerCase() !== 'compatible'
  );
  const compatibleProviders = providers.filter(
    (p) => (p.vehicleType || '').toLowerCase() === 'compatible'
  );

  // 第一轮：合入所有 HTTP / File / Inline provider 节点并标记 providerName（供单节点测速路由至 healthcheck）
  for (const provider of nonCompatibleProviders) {
    for (const node of provider.proxies || []) {
      if (!node || !node.name) continue;
      const provName = node['provider-name'] || provider.name;
      const existing = merged[node.name];
      if (!existing) {
        merged[node.name] = {
          ...node,
          history: Array.isArray(node.history) ? node.history : [],
          providerName: provName,
        };
      } else if (!isProxyGroupType(existing.type)) {
        const existingLast = getLastHistoryEntry(existing.history);
        const nodeLast = getLastHistoryEntry(node.history);
        const pickNodeHistory =
          Boolean(nodeLast) && (!existingLast || nodeLast!.timeMs > existingLast.timeMs);
        merged[node.name] = {
          ...node,
          ...existing,
          type: existing.type || node.type,
          udp: existing.udp ?? node.udp,
          tfo: existing.tfo ?? node.tfo,
          alive: pickNodeHistory ? node.alive : existing.alive ?? node.alive,
          history: pickNodeHistory ? node.history : existing.history,
          extra: { ...(node.extra || {}), ...(existing.extra || {}) },
          providerName: existing.providerName || provName,
        };
      }
    }
  }

  // 第二轮：兜底补齐 Compatible 内联集合中尚未出现在 /proxies 的节点
  for (const provider of compatibleProviders) {
    for (const node of provider.proxies || []) {
      if (!node || !node.name || merged[node.name]) continue;
      merged[node.name] = {
        ...node,
        history: Array.isArray(node.history) ? node.history : [],
        providerName: node['provider-name'] || undefined,
      };
    }
  }

  return merged;
}

export function findNodeProviderName(
  nodeName: string,
  proxies: Record<string, ProxyItem>,
  proxyProviders: Record<string, ProxyProvider>
): string | undefined {
  const existing = proxies[nodeName];
  if (existing && !isProxyGroupType(existing.type)) {
    const direct = existing.providerName || existing['provider-name'];
    if (direct) return direct;
  }

  const providers = Object.values(proxyProviders || {});
  for (const provider of providers) {
    if ((provider.vehicleType || '').toLowerCase() === 'compatible') continue;
    const found = (provider.proxies || []).find((p) => p?.name === nodeName);
    if (found) return found['provider-name'] || provider.name;
  }
  return undefined;
}

export type DelayTier = 'excellent' | 'good' | 'fair' | 'slow' | 'timeout' | 'unknown';

export function getDelayTier(delay: number | null): DelayTier {
  if (delay === null) return 'unknown';
  if (delay <= 0) return 'timeout';
  if (delay < 80) return 'excellent';
  if (delay < 180) return 'good';
  if (delay < 350) return 'fair';
  return 'slow';
}

export function getDelayLabel(delay: number | null): string {
  if (delay === null) return '未测速';
  if (delay <= 0) return '超时';
  return `${delay} ms`;
}

// 识别节点名称中的地区旗帜/二次元标签
export function extractRegionTag(name: string): { emoji: string; code: string } {
  const upper = name.toUpperCase();
  if (/(香港|HK|HONG\s?KONG|🇭🇰)/.test(upper)) return { emoji: '🇭🇰', code: 'HK' };
  if (/(日本|东京|大阪|JP|JAPAN|TOKYO|OSAKA|🇯🇵)/.test(upper)) return { emoji: '🇯🇵', code: 'JP' };
  if (/(台湾|台北|TW|TAIWAN|🇹🇼)/.test(upper)) return { emoji: '🇹🇼', code: 'TW' };
  if (/(新加坡|狮城|SG|SINGAPORE|🇸🇬)/.test(upper)) return { emoji: '🇸🇬', code: 'SG' };
  if (/(美国|洛杉矶|硅谷|西雅图|US|USA|AMERICA|🇺🇸)/.test(upper)) return { emoji: '🇺🇸', code: 'US' };
  if (/(韩国|首尔|KR|KOREA|🇰🇷)/.test(upper)) return { emoji: '🇰🇷', code: 'KR' };
  if (/(英国|伦敦|UK|🇬🇧)/.test(upper)) return { emoji: '🇬🇧', code: 'UK' };
  if (/(德国|法兰克福|DE|GERMANY|🇩🇪)/.test(upper)) return { emoji: '🇩🇪', code: 'DE' };
  if (/(法国|巴黎|FR|🇫🇷)/.test(upper)) return { emoji: '🇫🇷', code: 'FR' };
  if (/(加拿大|CA|🇨🇦)/.test(upper)) return { emoji: '🇨🇦', code: 'CA' };
  if (/(澳洲|澳大利亚|悉尼|AU|🇦🇺)/.test(upper)) return { emoji: '🇦🇺', code: 'AU' };
  if (/(荷兰|NL|🇳🇱)/.test(upper)) return { emoji: '🇳🇱', code: 'NL' };
  if (/(土耳其|TR|🇹🇷)/.test(upper)) return { emoji: '🇹🇷', code: 'TR' };
  if (/(DIRECT|直连)/.test(upper)) return { emoji: '🏠', code: 'DIR' };
  if (/(REJECT|拦截|广告)/.test(upper)) return { emoji: '🛡️', code: 'BLK' };
  if (/(自动|AUTO|URLTEST|延迟)/.test(upper)) return { emoji: '⚡', code: 'AUTO' };
  if (/(故障|FALLBACK)/.test(upper)) return { emoji: '🛟', code: 'FB' };
  if (/(均衡|LOADBALANCE)/.test(upper)) return { emoji: '⚖️', code: 'LB' };
  return { emoji: '✨', code: 'NODE' };
}

export function isProxyGroupType(type: string): boolean {
  const groupTypes = new Set([
    'Selector',
    'URLTest',
    'Fallback',
    'LoadBalance',
    'Relay',
    'Smart',
  ]);
  return groupTypes.has(type);
}

export function formatClockTime(date = new Date()): string {
  return [
    String(date.getHours()).padStart(2, '0'),
    String(date.getMinutes()).padStart(2, '0'),
    String(date.getSeconds()).padStart(2, '0'),
  ].join(':');
}

export function normalizeBaseUrl(profile: { protocol: 'http' | 'https'; host: string; port: string }): string {
  const cleanHost = profile.host.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const portPart = profile.port.trim() ? `:${profile.port.trim()}` : '';
  return `${profile.protocol}://${cleanHost}${portPart}`;
}
