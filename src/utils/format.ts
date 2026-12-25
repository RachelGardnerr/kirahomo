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

function parseHistoryTimeMs(iso?: string): number {
  if (!iso) return 0;
  const trimmed = iso.trim();
  if (!trimmed || trimmed.startsWith('0001-01-01')) return 0;
  // 截断 Go RFC3339Nano 超过 3 位的小数秒，兼容部分 Android WebView 的 Date.parse
  const normalized = trimmed.replace(/\.(\d{3})\d+/, '.$1');
  const parsed = Date.parse(normalized);
  if (!Number.isFinite(parsed) || parsed <= 946_684_800_000) return 0;
  return parsed;
}

function getLastHistoryEntry(history?: ProxyDelayHistory[]): { timeMs: number; delay: number } | null {
  if (!history || history.length === 0) return null;
  const last = history[history.length - 1];
  if (!last || typeof last.delay !== 'number' || !Number.isFinite(last.delay)) return null;
  const rawTime = typeof last.time === 'string' ? last.time.trim() : '';
  // Go 零值时间 (0001-01-01) 且 delay=0 属于未测速占位，不应误显示为“超时”
  if (last.delay <= 0 && rawTime.startsWith('0001-01-01')) {
    return null;
  }
  return {
    timeMs: parseHistoryTimeMs(rawTime),
    delay: last.delay,
  };
}

export function getLatestDelay(history?: { delay: number }[]): number | null {
  if (!history || history.length === 0) return null;
  const last = history[history.length - 1];
  return typeof last.delay === 'number' ? last.delay : null;
}

function normalizePreferredUrls(
  preferredUrls?: string | Array<string | undefined | null>
): string[] {
  const raw = Array.isArray(preferredUrls) ? preferredUrls : [preferredUrls];
  const out: string[] = [];
  for (const u of raw) {
    const clean = (u || '').trim();
    if (clean && !out.includes(clean)) {
      out.push(clean);
    }
  }
  return out;
}

interface DelayCandidate {
  timeMs: number;
  delay: number;
  alive?: boolean;
  source: 'extra' | 'history';
  url?: string;
  priority: number;
}

function compareDelayCandidates(a: DelayCandidate, b: DelayCandidate): number {
  const timeDiff = a.timeMs - b.timeMs;
  if (Math.abs(timeDiff) > 1000) {
    return timeDiff;
  }
  // 同一秒内或缺少时间戳时：优先有效正延迟，其次高优先级 URL，其次精确时间戳
  const aPositive = a.delay > 0 ? 1 : 0;
  const bPositive = b.delay > 0 ? 1 : 0;
  if (aPositive !== bPositive) return aPositive - bPositive;
  if (a.priority !== b.priority) return a.priority - b.priority;
  return timeDiff;
}

// 兼容 Mihomo history 与全部 extra[url].history：
// 1. 若策略组/订阅自带 testUrl（preferredUrls 首项且与 extra 键精确匹配），优先对齐核心控制模式返回该 testUrl 的最新记录
// 2. 否则按时间戳在 history 与全部 extra[url] 中取最新结果，防止启动期或默认 health-check 的 history=0 屏蔽其他面板写入 extra[url] 的正常延迟
// 3. 当手工测速在当前测速 URL 确实超时时，准确显示超时
export function getProxyLatestDelay(
  item?: ProxyItem | null,
  preferredUrls?: string | Array<string | undefined | null>
): number | null {
  if (!item) return null;
  const prefs = normalizePreferredUrls(preferredUrls);
  // 若传入了多个候选 URL（通常为 [group.testUrl, settings.latencyTestUrl]），且首项专属 testUrl 在 extra 中已有正延迟记录，优先采用它
  if (prefs.length > 1 && item.extra) {
    const primaryUrl = prefs[0];
    const primaryBucket = item.extra[primaryUrl];
    const primaryEntry = getLastHistoryEntry(primaryBucket?.history);
    if (primaryEntry && primaryEntry.delay > 0) {
      return primaryEntry.delay;
    }
  }

  const candidates: DelayCandidate[] = [];

  const baseEntry = getLastHistoryEntry(item.history);
  if (baseEntry) {
    candidates.push({
      timeMs: baseEntry.timeMs,
      delay: baseEntry.delay,
      alive: item.alive,
      source: 'history',
      priority: 0,
    });
  }

  const extraEntries: DelayCandidate[] = [];
  if (item.extra) {
    for (const [url, bucket] of Object.entries(item.extra)) {
      const entry = getLastHistoryEntry(bucket?.history);
      if (!entry) continue;
      const prefIdx = prefs.indexOf(url);
      const priority = prefIdx >= 0 ? 100 - prefIdx : 10;
      const cand: DelayCandidate = {
        timeMs: entry.timeMs,
        delay: entry.delay,
        alive: bucket?.alive,
        source: 'extra',
        url,
        priority,
      };
      extraEntries.push(cand);
      candidates.push(cand);
    }
  }

  if (candidates.length === 0) return null;

  let best = candidates[0];
  for (let i = 1; i < candidates.length; i += 1) {
    if (compareDelayCandidates(candidates[i], best) > 0) {
      best = candidates[i];
    }
  }

  // 若胜出项仅来自默认 history 且为 0（超时），而没有任何优先测速 URL 明确记录更新的超时，
  // 但 extra 中存在其他面板/配置 URL 测得的有效可用延迟，则优先展示该有效延迟，避免刚启动全显“超时”
  if (best.source === 'history' && best.delay <= 0 && extraEntries.length > 0) {
    const positiveExtras = extraEntries.filter((c) => c.delay > 0 && c.alive !== false);
    if (positiveExtras.length > 0) {
      let bestPositive = positiveExtras[0];
      for (let i = 1; i < positiveExtras.length; i += 1) {
        if (compareDelayCandidates(positiveExtras[i], bestPositive) > 0) {
          bestPositive = positiveExtras[i];
        }
      }
      const preferredFailedNewer = extraEntries.some(
        (c) => c.priority >= 50 && c.delay <= 0 && c.timeMs >= bestPositive.timeMs
      );
      if (!preferredFailedNewer) {
        return bestPositive.delay;
      }
    }
  }

  return best.delay;
}

// 解析策略组当前生效节点的延迟：优先沿 now 链向下直达最终叶子节点，避免中间策略组自带 stale delay=0 遮蔽正常节点延迟
export function getGroupCurrentDelay(
  proxies: Record<string, ProxyItem>,
  group?: ProxyItem | null,
  preferredUrl?: string
): number | null {
  if (!group) return null;
  const visited = new Set<string>([group.name]);
  const chain: ProxyItem[] = [group];
  const collectedUrls: Array<string | undefined> = [];
  if (group.testUrl) collectedUrls.push(group.testUrl);

  let cursor: ProxyItem | undefined = group;
  for (let depth = 0; depth < 8; depth += 1) {
    const nextName: string | undefined = cursor?.now;
    if (!nextName || visited.has(nextName)) break;
    visited.add(nextName);
    const nextItem: ProxyItem | undefined = proxies[nextName];
    if (!nextItem) break;
    chain.push(nextItem);
    if (nextItem.testUrl) collectedUrls.unshift(nextItem.testUrl);
    if (isProxyGroupType(nextItem.type)) {
      cursor = nextItem;
      continue;
    }
    break;
  }

  collectedUrls.push(preferredUrl);

  // 从最深叶子节点向根节点回溯：叶子节点有延迟（无论正值或真实超时）优先采用；若无记录再回退到上游组
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const d = getProxyLatestDelay(chain[i], collectedUrls);
    if (d !== null) return d;
  }
  return null;
}

function pickFresherHistory(
  primary?: ProxyDelayHistory[],
  secondary?: ProxyDelayHistory[]
): { history: ProxyDelayHistory[]; fromSecondary: boolean } {
  const a = Array.isArray(primary) ? primary : [];
  const b = Array.isArray(secondary) ? secondary : [];
  const aLast = getLastHistoryEntry(a);
  const bLast = getLastHistoryEntry(b);
  if (!aLast && !bLast) return { history: a.length >= b.length ? a : b, fromSecondary: b.length > a.length };
  if (!aLast) return { history: b, fromSecondary: true };
  if (!bLast) return { history: a, fromSecondary: false };
  if (bLast.timeMs > aLast.timeMs) return { history: b, fromSecondary: true };
  if (bLast.timeMs < aLast.timeMs) return { history: a, fromSecondary: false };
  if (bLast.delay > 0 && aLast.delay <= 0) return { history: b, fromSecondary: true };
  return { history: a, fromSecondary: false };
}

function mergeExtraDelayMaps(
  primary?: Record<string, { alive?: boolean; history?: ProxyDelayHistory[] }>,
  secondary?: Record<string, { alive?: boolean; history?: ProxyDelayHistory[] }>
): Record<string, { alive?: boolean; history?: ProxyDelayHistory[] }> | undefined {
  if (!primary && !secondary) return undefined;
  const out: Record<string, { alive?: boolean; history?: ProxyDelayHistory[] }> = {};
  const keys = new Set([
    ...Object.keys(primary || {}),
    ...Object.keys(secondary || {}),
  ]);
  for (const key of keys) {
    const pBucket = primary?.[key];
    const sBucket = secondary?.[key];
    if (pBucket && !sBucket) {
      out[key] = pBucket;
    } else if (!pBucket && sBucket) {
      out[key] = sBucket;
    } else if (pBucket && sBucket) {
      const picked = pickFresherHistory(pBucket.history, sBucket.history);
      out[key] = {
        alive: picked.fromSecondary
          ? sBucket.alive ?? pBucket.alive
          : pBucket.alive ?? sBucket.alive,
        history: picked.history,
      };
    }
  }
  return out;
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
        const pickedHist = pickFresherHistory(existing.history, node.history);
        merged[node.name] = {
          ...node,
          ...existing,
          type: existing.type || node.type,
          udp: existing.udp ?? node.udp,
          tfo: existing.tfo ?? node.tfo,
          alive: pickedHist.fromSecondary ? node.alive ?? existing.alive : existing.alive ?? node.alive,
          history: pickedHist.history,
          extra: mergeExtraDelayMaps(existing.extra, node.extra),
          providerName: existing.providerName || provName,
        };
      }
    }
  }

  // 第二轮：兜底补齐 Compatible 内联集合中的节点，并合并更新的 history/extra 延迟记录
  for (const provider of compatibleProviders) {
    for (const node of provider.proxies || []) {
      if (!node || !node.name) continue;
      const existing = merged[node.name];
      if (!existing) {
        merged[node.name] = {
          ...node,
          history: Array.isArray(node.history) ? node.history : [],
          providerName: node['provider-name'] || undefined,
        };
      } else if (!isProxyGroupType(existing.type)) {
        const pickedHist = pickFresherHistory(existing.history, node.history);
        merged[node.name] = {
          ...existing,
          alive: pickedHist.fromSecondary ? node.alive ?? existing.alive : existing.alive ?? node.alive,
          history: pickedHist.history,
          extra: mergeExtraDelayMaps(existing.extra, node.extra),
        };
      }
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

// 检测节点/策略组名称是否已自带国旗 Emoji 或前置 Emoji，避免在卡片前重复叠加旗帜浪费宽度
export function hasEmbeddedOrLeadingEmoji(name: string): boolean {
  const trimmed = (name || '').trim();
  if (!trimmed) return false;
  // 包含任意区域指示符国旗（如 🇯🇵 🇩🇪 🇸🇬 🇭🇰 🇺🇸）
  if (/[\u{1F1E6}-\u{1F1FF}]{2}/u.test(trimmed)) return true;
  // 开头已带图标 Emoji（如 ✨ ⚡ 🎯 🛡️ 📺 🤖 🎬 🏠 等）
  if (/^[\u{2600}-\u{27BF}\u{1F300}-\u{1FAFF}]/u.test(trimmed)) return true;
  return false;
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

/**
 * 按照 Mihomo 启动配置（config.yaml 中 proxy-groups 的声明顺序）对策略组排序。
 * Mihomo 的 GET /proxies JSON 键会按 Go map 字母序序列化，而内置 GLOBAL 策略组的
 * `all` 列表严格保留了启动配置中的原始顺序；GLOBAL 本身置于末尾。
 */
export function sortProxyGroupsByConfigOrder(
  proxies: Record<string, ProxyItem>,
  groups: ProxyItem[]
): ProxyItem[] {
  const globalOrder = proxies.GLOBAL?.all || [];
  const orderMap = new Map<string, number>();
  globalOrder.forEach((name, idx) => {
    if (!orderMap.has(name)) {
      orderMap.set(name, idx);
    }
  });

  return [...groups].sort((a, b) => {
    if (a.name === 'GLOBAL') return 1;
    if (b.name === 'GLOBAL') return -1;
    const ia = orderMap.get(a.name);
    const ib = orderMap.get(b.name);
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia !== undefined) return -1;
    if (ib !== undefined) return 1;
    return 0;
  });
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
