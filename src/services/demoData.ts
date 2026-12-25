import type {
  ConnectionItem,
  ConnectionsSnapshot,
  LogEntry,
  MihomoConfig,
  MihomoVersion,
  ProxiesResponse,
  ProxyItem,
  ProxyProvidersResponse,
  RuleProvidersResponse,
  RulesResponse,
} from '../types/mihomo';
import { formatClockTime } from '../utils/format';

// 二次元沉浸式演示引擎：即使未启动本地 mihomo 内核，也能完整体验所有交互与动画

export const DEMO_VERSION: MihomoVersion = {
  version: 'v1.19.3-meta-kira',
  meta: true,
  premium: true,
};

const nowIso = () => new Date().toISOString();

function makeNode(name: string, type: string, delay: number, udp = true, tfo = true): ProxyItem {
  return {
    name,
    type,
    udp,
    xudp: udp,
    tfo,
    alive: delay > 0,
    history: [{ time: nowIso(), delay }],
  };
}

export function createInitialDemoProxies(): ProxiesResponse {
  const nodes: Record<string, ProxyItem> = {
    '🇯🇵 东京 · 秋叶原 IEPL 01': makeNode('🇯🇵 东京 · 秋叶原 IEPL 01', 'Shadowsocks', 46),
    '🇯🇵 东京 · 涩谷星穹 02': makeNode('🇯🇵 东京 · 涩谷星穹 02', 'Trojan', 54),
    '🇯🇵 大阪 · 樱花樱吹雪 03': makeNode('🇯🇵 大阪 · 樱花樱吹雪 03', 'VLESS', 63),
    '🇭🇰 香港 · 维港专线 01': makeNode('🇭🇰 香港 · 维港专线 01', 'Hysteria2', 28),
    '🇭🇰 香港 · 翡翠云端 02': makeNode('🇭🇰 香港 · 翡翠云端 02', 'Trojan', 34),
    '🇭🇰 香港 · 极速 BGP 03': makeNode('🇭🇰 香港 · 极速 BGP 03', 'Shadowsocks', 41),
    '🇹🇼 台北 · 霓虹夜市 01': makeNode('🇹🇼 台北 · 霓虹夜市 01', 'VLESS', 58),
    '🇸🇬 新加坡 · 星耀狮城 01': makeNode('🇸🇬 新加坡 · 星耀狮城 01', 'Hysteria2', 76),
    '🇸🇬 新加坡 · 极光节点 02': makeNode('🇸🇬 新加坡 · 极光节点 02', 'VMess', 92),
    '🇺🇸 硅谷 · 星际实验室 01': makeNode('🇺🇸 硅谷 · 星际实验室 01', 'VLESS', 142),
    '🇺🇸 洛杉矶 · 太平洋专线 02': makeNode('🇺🇸 洛杉矶 · 太平洋专线 02', 'Tuic', 158),
    '🇰🇷 首尔 · 星辰电竞 01': makeNode('🇰🇷 首尔 · 星辰电竞 01', 'Shadowsocks', 69),
    '🇬🇧 伦敦 · 雾都观测站 01': makeNode('🇬🇧 伦敦 · 雾都观测站 01', 'Trojan', 214),
    '🇩🇪 法兰克福 · 莱茵星轨 01': makeNode('🇩🇪 法兰克福 · 莱茵星轨 01', 'VLESS', 248),
    DIRECT: makeNode('DIRECT', 'Direct', 12),
    REJECT: makeNode('REJECT', 'Reject', 0, false, false),
  };

  const allNodes = [
    '🇭🇰 香港 · 维港专线 01',
    '🇭🇰 香港 · 翡翠云端 02',
    '🇭🇰 香港 · 极速 BGP 03',
    '🇯🇵 东京 · 秋叶原 IEPL 01',
    '🇯🇵 东京 · 涩谷星穹 02',
    '🇯🇵 大阪 · 樱花樱吹雪 03',
    '🇹🇼 台北 · 霓虹夜市 01',
    '🇸🇬 新加坡 · 星耀狮城 01',
    '🇸🇬 新加坡 · 极光节点 02',
    '🇰🇷 首尔 · 星辰电竞 01',
    '🇺🇸 硅谷 · 星际实验室 01',
    '🇺🇸 洛杉矶 · 太平洋专线 02',
    '🇬🇧 伦敦 · 雾都观测站 01',
    '🇩🇪 法兰克福 · 莱茵星轨 01',
  ];

  const groups: Record<string, ProxyItem> = {
    '✨ 星穹总控': {
      name: '✨ 星穹总控',
      type: 'Selector',
      now: '⚡ 自动测速',
      all: ['⚡ 自动测速', '🌸 日本樱花组', '🇭🇰 香港专线组', ...allNodes, 'DIRECT'],
      history: [{ time: nowIso(), delay: 28 }],
    },
    '⚡ 自动测速': {
      name: '⚡ 自动测速',
      type: 'URLTest',
      now: '🇭🇰 香港 · 维港专线 01',
      all: allNodes.slice(0, 8),
      history: [{ time: nowIso(), delay: 28 }],
    },
    '🌸 日本樱花组': {
      name: '🌸 日本樱花组',
      type: 'Selector',
      now: '🇯🇵 东京 · 秋叶原 IEPL 01',
      all: ['🇯🇵 东京 · 秋叶原 IEPL 01', '🇯🇵 东京 · 涩谷星穹 02', '🇯🇵 大阪 · 樱花樱吹雪 03'],
      history: [{ time: nowIso(), delay: 46 }],
    },
    '🇭🇰 香港专线组': {
      name: '🇭🇰 香港专线组',
      type: 'URLTest',
      now: '🇭🇰 香港 · 维港专线 01',
      all: ['🇭🇰 香港 · 维港专线 01', '🇭🇰 香港 · 翡翠云端 02', '🇭🇰 香港 · 极速 BGP 03'],
      history: [{ time: nowIso(), delay: 28 }],
    },
    '📺 番剧与流媒体': {
      name: '📺 番剧与流媒体',
      type: 'Selector',
      now: '🇹🇼 台北 · 霓虹夜市 01',
      all: [
        '🇹🇼 台北 · 霓虹夜市 01',
        '🇯🇵 东京 · 秋叶原 IEPL 01',
        '🇭🇰 香港 · 维港专线 01',
        '🇸🇬 新加坡 · 星耀狮城 01',
        '🇺🇸 洛杉矶 · 太平洋专线 02',
      ],
      history: [{ time: nowIso(), delay: 58 }],
    },
    '🤖 AI 智脑专线': {
      name: '🤖 AI 智脑专线',
      type: 'Selector',
      now: '🇺🇸 硅谷 · 星际实验室 01',
      all: [
        '🇺🇸 硅谷 · 星际实验室 01',
        '🇯🇵 东京 · 涩谷星穹 02',
        '🇸🇬 新加坡 · 星耀狮城 01',
        '🇬🇧 伦敦 · 雾都观测站 01',
      ],
      history: [{ time: nowIso(), delay: 142 }],
    },
    '🎮 次元游戏加速': {
      name: '🎮 次元游戏加速',
      type: 'Fallback',
      now: '🇯🇵 东京 · 秋叶原 IEPL 01',
      all: ['🇯🇵 东京 · 秋叶原 IEPL 01', '🇰🇷 首尔 · 星辰电竞 01', '🇭🇰 香港 · 极速 BGP 03', 'DIRECT'],
      history: [{ time: nowIso(), delay: 46 }],
    },
    '🛡️ 结界拦截': {
      name: '🛡️ 结界拦截',
      type: 'Selector',
      now: 'REJECT',
      all: ['REJECT', 'DIRECT'],
      history: [],
    },
    GLOBAL: {
      name: 'GLOBAL',
      type: 'Selector',
      now: '✨ 星穹总控',
      all: [
        '✨ 星穹总控',
        '⚡ 自动测速',
        '🌸 日本樱花组',
        '🇭🇰 香港专线组',
        '📺 番剧与流媒体',
        '🤖 AI 智脑专线',
        '🎮 次元游戏加速',
        '🛡️ 结界拦截',
        ...allNodes,
        'DIRECT',
      ],
      history: [{ time: nowIso(), delay: 28 }],
    },
  };

  return { proxies: { ...groups, ...nodes } };
}

export const DEMO_PROXY_PROVIDERS: ProxyProvidersResponse = {
  providers: {
    'Starlight-Airport': {
      name: 'Starlight-Airport',
      type: 'Proxy',
      vehicleType: 'HTTP',
      updatedAt: new Date(Date.now() - 18 * 60_000).toISOString(),
      subscriptionInfo: {
        Upload: 18_420_000_000,
        Download: 164_850_000_000,
        Total: 536_870_912_000, // 500 GB
        Expire: Math.floor(Date.now() / 1000) + 148 * 86400,
      },
      proxies: [
        makeNode('🇭🇰 香港 · 维港专线 01', 'Hysteria2', 28),
        makeNode('🇭🇰 香港 · 翡翠云端 02', 'Trojan', 34),
        makeNode('🇯🇵 东京 · 秋叶原 IEPL 01', 'Shadowsocks', 46),
        makeNode('🇯🇵 东京 · 涩谷星穹 02', 'Trojan', 54),
        makeNode('🇹🇼 台北 · 霓虹夜市 01', 'VLESS', 58),
        makeNode('🇸🇬 新加坡 · 星耀狮城 01', 'Hysteria2', 76),
        makeNode('🇺🇸 硅谷 · 星际实验室 01', 'VLESS', 142),
      ],
    },
    'Sakura-IEPL-Backup': {
      name: 'Sakura-IEPL-Backup',
      type: 'Proxy',
      vehicleType: 'HTTP',
      updatedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
      subscriptionInfo: {
        Upload: 6_100_000_000,
        Download: 42_300_000_000,
        Total: 214_748_364_800, // 200 GB
        Expire: Math.floor(Date.now() / 1000) + 65 * 86400,
      },
      proxies: [
        makeNode('🇯🇵 大阪 · 樱花樱吹雪 03', 'VLESS', 63),
        makeNode('🇭🇰 香港 · 极速 BGP 03', 'Shadowsocks', 41),
        makeNode('🇰🇷 首尔 · 星辰电竞 01', 'Shadowsocks', 69),
        makeNode('🇺🇸 洛杉矶 · 太平洋专线 02', 'Tuic', 158),
        makeNode('🇬🇧 伦敦 · 雾都观测站 01', 'Trojan', 214),
      ],
    },
    // 模拟真实 Mihomo 会返回的 Compatible 内联项，验证已自动与订阅隔离
    default: {
      name: 'default',
      type: 'Proxy',
      vehicleType: 'Compatible',
      updatedAt: '0001-01-01T00:00:00Z',
      proxies: [],
    },
  },
};

export const DEMO_RULE_PROVIDERS: RuleProvidersResponse = {
  providers: {
    'anime-streaming': {
      name: 'anime-streaming',
      type: 'Rule',
      vehicleType: 'HTTP',
      behavior: 'domain',
      format: 'mrs',
      ruleCount: 382,
      updatedAt: new Date(Date.now() - 45 * 60_000).toISOString(),
    },
    'ai-services': {
      name: 'ai-services',
      type: 'Rule',
      vehicleType: 'HTTP',
      behavior: 'classical',
      format: 'yaml',
      ruleCount: 164,
      updatedAt: new Date(Date.now() - 90 * 60_000).toISOString(),
    },
    'reject-ads': {
      name: 'reject-ads',
      type: 'Rule',
      vehicleType: 'HTTP',
      behavior: 'domain',
      format: 'mrs',
      ruleCount: 84520,
      updatedAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
    },
    'cn-direct': {
      name: 'cn-direct',
      type: 'Rule',
      vehicleType: 'HTTP',
      behavior: 'domain',
      format: 'mrs',
      ruleCount: 51240,
      updatedAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
    },
  },
};

export const DEMO_RULES: RulesResponse = {
  rules: [
    { type: 'DOMAIN-SUFFIX', payload: 'pixiv.net', proxy: '🌸 日本樱花组' },
    { type: 'DOMAIN-SUFFIX', payload: 'pximg.net', proxy: '🌸 日本樱花组' },
    { type: 'DOMAIN-SUFFIX', payload: 'ani.gamer.com.tw', proxy: '📺 番剧与流媒体' },
    { type: 'DOMAIN-SUFFIX', payload: 'crunchyroll.com', proxy: '📺 番剧与流媒体' },
    { type: 'DOMAIN-SUFFIX', payload: 'youtube.com', proxy: '📺 番剧与流媒体' },
    { type: 'DOMAIN-SUFFIX', payload: 'googlevideo.com', proxy: '📺 番剧与流媒体' },
    { type: 'DOMAIN-SUFFIX', payload: 'gemini.google.com', proxy: '🤖 AI 智脑专线' },
    { type: 'DOMAIN-SUFFIX', payload: 'openai.com', proxy: '🤖 AI 智脑专线' },
    { type: 'DOMAIN-SUFFIX', payload: 'anthropic.com', proxy: '🤖 AI 智脑专线' },
    { type: 'DOMAIN-SUFFIX', payload: 'github.com', proxy: '✨ 星穹总控' },
    { type: 'DOMAIN-SUFFIX', payload: 'githubusercontent.com', proxy: '✨ 星穹总控' },
    { type: 'DOMAIN-SUFFIX', payload: 'dmm.com', proxy: '🎮 次元游戏加速' },
    { type: 'DOMAIN-SUFFIX', payload: 'steampowered.com', proxy: '🎮 次元游戏加速' },
    { type: 'DOMAIN-SUFFIX', payload: 'hoyoverse.com', proxy: '🎮 次元游戏加速' },
    { type: 'RULE-SET', payload: 'reject-ads', proxy: '🛡️ 结界拦截', size: 84520 },
    { type: 'DOMAIN-KEYWORD', payload: 'doubleclick', proxy: '🛡️ 结界拦截' },
    { type: 'DOMAIN-SUFFIX', payload: 'bilibili.com', proxy: 'DIRECT' },
    { type: 'DOMAIN-SUFFIX', payload: 'hdslb.com', proxy: 'DIRECT' },
    { type: 'DOMAIN-SUFFIX', payload: 'music.163.com', proxy: 'DIRECT' },
    { type: 'RULE-SET', payload: 'cn-direct', proxy: 'DIRECT', size: 51240 },
    { type: 'GEOIP', payload: 'CN', proxy: 'DIRECT' },
    { type: 'MATCH', payload: '', proxy: '✨ 星穹总控' },
  ],
};

export const DEMO_INITIAL_CONFIG: MihomoConfig = {
  port: 7890,
  'socks-port': 7891,
  'redir-port': 0,
  'tproxy-port': 0,
  'mixed-port': 7897,
  'allow-lan': true,
  'bind-address': '*',
  mode: 'rule',
  'log-level': 'info',
  ipv6: true,
  'external-controller': '127.0.0.1:9090',
  tun: {
    enable: true,
    stack: 'mixed',
    device: 'Mihomo-Kira',
    'auto-route': true,
  },
  sniffing: true,
  'unified-delay': true,
};

interface DemoConnectionSeed {
  host: string;
  dstIp: string;
  dstPort: string;
  network: 'tcp' | 'udp';
  process: string;
  rule: string;
  rulePayload: string;
  chains: string[];
  baseUp: number;
  baseDown: number;
}

const CONNECTION_SEEDS: DemoConnectionSeed[] = [
  {
    host: 'i.pximg.net',
    dstIp: '210.140.92.142',
    dstPort: '443',
    network: 'tcp',
    process: 'chrome.exe',
    rule: 'DOMAIN-SUFFIX',
    rulePayload: 'pximg.net',
    chains: ['🇯🇵 东京 · 秋叶原 IEPL 01', '🌸 日本樱花组'],
    baseUp: 42_000,
    baseDown: 1_850_000,
  },
  {
    host: 'rr3---sn-ogueln7d.googlevideo.com',
    dstIp: '142.250.196.110',
    dstPort: '443',
    network: 'udp',
    process: 'chrome.exe',
    rule: 'DOMAIN-SUFFIX',
    rulePayload: 'googlevideo.com',
    chains: ['🇹🇼 台北 · 霓虹夜市 01', '📺 番剧与流媒体'],
    baseUp: 86_000,
    baseDown: 4_200_000,
  },
  {
    host: 'generativelanguage.googleapis.com',
    dstIp: '142.251.40.10',
    dstPort: '443',
    network: 'tcp',
    process: 'Antigravity.exe',
    rule: 'DOMAIN-SUFFIX',
    rulePayload: 'googleapis.com',
    chains: ['🇺🇸 硅谷 · 星际实验室 01', '🤖 AI 智脑专线'],
    baseUp: 120_000,
    baseDown: 680_000,
  },
  {
    host: 'api.github.com',
    dstIp: '20.205.243.168',
    dstPort: '443',
    network: 'tcp',
    process: 'Code.exe',
    rule: 'DOMAIN-SUFFIX',
    rulePayload: 'github.com',
    chains: ['🇭🇰 香港 · 维港专线 01', '⚡ 自动测速', '✨ 星穹总控'],
    baseUp: 24_000,
    baseDown: 210_000,
  },
  {
    host: 'ani.gamer.com.tw',
    dstIp: '104.18.26.44',
    dstPort: '443',
    network: 'tcp',
    process: 'msedge.exe',
    rule: 'DOMAIN-SUFFIX',
    rulePayload: 'ani.gamer.com.tw',
    chains: ['🇹🇼 台北 · 霓虹夜市 01', '📺 番剧与流媒体'],
    baseUp: 18_000,
    baseDown: 950_000,
  },
  {
    host: 'upos-sz-mirrorcos.bilivideo.com',
    dstIp: '119.147.224.88',
    dstPort: '443',
    network: 'tcp',
    process: 'bilibili.exe',
    rule: 'DOMAIN-SUFFIX',
    rulePayload: 'bilibili.com',
    chains: ['DIRECT'],
    baseUp: 12_000,
    baseDown: 1_260_000,
  },
  {
    host: 'hk-game-gw.hoyoverse.com',
    dstIp: '47.242.180.91',
    dstPort: '22102',
    network: 'udp',
    process: 'StarRail.exe',
    rule: 'DOMAIN-SUFFIX',
    rulePayload: 'hoyoverse.com',
    chains: ['🇯🇵 东京 · 秋叶原 IEPL 01', '🎮 次元游戏加速'],
    baseUp: 65_000,
    baseDown: 145_000,
  },
  {
    host: 'discord.com',
    dstIp: '162.159.138.232',
    dstPort: '443',
    network: 'tcp',
    process: 'Discord.exe',
    rule: 'MATCH',
    rulePayload: '',
    chains: ['🇭🇰 香港 · 维港专线 01', '⚡ 自动测速', '✨ 星穹总控'],
    baseUp: 16_000,
    baseDown: 84_000,
  },
];

export class DemoSimulator {
  private connections: ConnectionItem[] = [];
  private uploadTotal = 892_450_120;
  private downloadTotal = 9_428_310_400;
  private memoryInUse = 68_400_000;
  private tickCount = 0;

  constructor() {
    const now = Date.now();
    this.connections = CONNECTION_SEEDS.map((seed, idx) => ({
      id: `demo-conn-${idx + 1}`,
      metadata: {
        network: seed.network,
        type: idx % 3 === 2 ? 'Socks5' : 'Tun',
        inboundName: idx % 3 === 2 ? 'mixed-in' : 'Mihomo',
        sourceIP: '198.18.0.1',
        destinationIP: seed.dstIp,
        sourcePort: String(51200 + idx * 137),
        destinationPort: seed.dstPort,
        host: seed.host,
        dnsMode: 'fake-ip',
        processPath: `C:\\Program Files\\${seed.process}`,
      },
      upload: Math.floor(seed.baseUp * (12 + idx * 4)),
      download: Math.floor(seed.baseDown * (18 + idx * 7)),
      start: new Date(now - (idx + 1) * 47_000).toISOString(),
      chains: [...seed.chains],
      rule: seed.rule,
      rulePayload: seed.rulePayload,
      uploadSpeed: seed.baseUp,
      downloadSpeed: seed.baseDown,
    }));
  }

  public closeConnection(id: string): void {
    this.connections = this.connections.filter((c) => c.id !== id);
  }

  public closeAllConnections(): void {
    this.connections = [];
  }

  public tick(): {
    traffic: { up: number; down: number };
    memory: { inuse: number; oslimit: number };
    connections: ConnectionsSnapshot;
    log?: LogEntry;
  } {
    this.tickCount += 1;

    // 如果演示中用户清空了连接，间隔几个周期自动补充新会话让界面恢复生气
    if (this.connections.length < 3 && this.tickCount % 4 === 0) {
      const seed = CONNECTION_SEEDS[this.tickCount % CONNECTION_SEEDS.length];
      this.connections.unshift({
        id: `demo-conn-${Date.now()}-${this.tickCount}`,
        metadata: {
          network: seed.network,
          type: 'Tun',
          inboundName: 'Mihomo',
          sourceIP: '198.18.0.1',
          destinationIP: seed.dstIp,
          sourcePort: String(52000 + (this.tickCount % 900)),
          destinationPort: seed.dstPort,
          host: seed.host,
          dnsMode: 'fake-ip',
          processPath: `C:\\Program Files\\${seed.process}`,
        },
        upload: seed.baseUp,
        download: seed.baseDown,
        start: new Date().toISOString(),
        chains: [...seed.chains],
        rule: seed.rule,
        rulePayload: seed.rulePayload,
        uploadSpeed: seed.baseUp,
        downloadSpeed: seed.baseDown,
      });
    }

    let up = 0;
    let down = 0;
    const wave = 0.65 + 0.55 * Math.sin(this.tickCount * 0.45) + 0.25 * Math.cos(this.tickCount * 0.9);

    this.connections = this.connections.map((conn, i) => {
      const seed = CONNECTION_SEEDS[i % CONNECTION_SEEDS.length];
      const jitterUp = Math.max(1200, Math.floor(seed.baseUp * (0.4 + Math.random() * 0.9) * wave));
      const jitterDown = Math.max(4000, Math.floor(seed.baseDown * (0.35 + Math.random() * 1.15) * wave));
      up += jitterUp;
      down += jitterDown;
      return {
        ...conn,
        upload: conn.upload + jitterUp,
        download: conn.download + jitterDown,
        uploadSpeed: jitterUp,
        downloadSpeed: jitterDown,
      };
    });

    this.uploadTotal += up;
    this.downloadTotal += down;
    this.memoryInUse = Math.max(
      48_000_000,
      Math.min(118_000_000, this.memoryInUse + Math.floor((Math.random() - 0.48) * 1_400_000))
    );

    let log: LogEntry | undefined;
    if (this.tickCount % 2 === 0) {
      const sampleLogs: Array<{ type: LogEntry['type']; payload: string }> = [
        {
          type: 'info',
          payload: `[TCP] 198.18.0.1:53214 --> i.pximg.net:443 match DomainSuffix(pximg.net) using 🌸 日本樱花组[🇯🇵 东京 · 秋叶原 IEPL 01]`,
        },
        {
          type: 'info',
          payload: `[UDP] 198.18.0.1:58412 --> rr3.googlevideo.com:443 match DomainSuffix(googlevideo.com) using 📺 番剧与流媒体[🇹🇼 台北 · 霓虹夜市 01]`,
        },
        {
          type: 'debug',
          payload: `[DNS] resolve ani.gamer.com.tw from https://dns.alidns.com/dns-query -> FakeIP 198.18.0.42 (11ms)`,
        },
        {
          type: 'warning',
          payload: `[Rule] match DomainKeyword(doubleclick) -> 🛡️ 结界拦截[REJECT] 已成功拦截广告追踪请求`,
        },
        {
          type: 'info',
          payload: `[TCP] 198.18.0.1:51408 --> generativelanguage.googleapis.com:443 match RuleSet(ai-services) using 🤖 AI 智脑专线[🇺🇸 硅谷 · 星际实验室 01]`,
        },
        {
          type: 'debug',
          payload: `[URLTest] group ⚡ 自动测速 health check completed -> fastest: 🇭🇰 香港 · 维港专线 01 (28ms)`,
        },
      ];
      const pick = sampleLogs[this.tickCount % sampleLogs.length];
      log = {
        id: `demo-log-${Date.now()}-${this.tickCount}`,
        type: pick.type,
        payload: pick.payload,
        timestamp: formatClockTime(),
      };
    }

    return {
      traffic: { up, down },
      memory: { inuse: this.memoryInUse, oslimit: 536_870_912 },
      connections: {
        uploadTotal: this.uploadTotal,
        downloadTotal: this.downloadTotal,
        connections: [...this.connections],
        memory: this.memoryInUse,
      },
      log,
    };
  }
}

export const INITIAL_DEMO_LOGS: LogEntry[] = [
  {
    id: 'init-1',
    type: 'info',
    payload: '[Mihomo] KiraHomo 星穹次元控制面板已连接 (演示模式 · 可随时在右上角切换真实 Mihomo 后端)',
    timestamp: formatClockTime(new Date(Date.now() - 8000)),
  },
  {
    id: 'init-2',
    type: 'info',
    payload: '[TUN] 虚拟网卡 Mihomo-Kira 启动完成，Mixed Stack 就绪，Fake-IP 结界已展开',
    timestamp: formatClockTime(new Date(Date.now() - 5000)),
  },
  {
    id: 'init-3',
    type: 'debug',
    payload: '[Provider] Starlight-Airport 订阅解析成功，共加载 14 个星轨节点',
    timestamp: formatClockTime(new Date(Date.now() - 3000)),
  },
  {
    id: 'init-4',
    type: 'warning',
    payload: '[Rule] 结界拦截已拦截 12 条 trackers.doubleclick.net 请求',
    timestamp: formatClockTime(new Date(Date.now() - 1000)),
  },
];
