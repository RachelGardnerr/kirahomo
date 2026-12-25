// Mihomo (Clash.Meta) RESTful API 完整类型定义

export type ProxyMode = 'rule' | 'global' | 'direct';

export type LogLevel = 'debug' | 'info' | 'warning' | 'error' | 'silent';

export type ThemeId =
  | 'starlight'
  | 'sakura'
  | 'cyber-berry'
  | 'miku-breeze'
  | 'sunset-vermilion'
  | 'matcha-kyoto';

export type MascotMode = 'live2d' | 'portrait';
export type VoiceLang = 'zh' | 'ja';
export type CustomVoiceSlot =
  | 'default'
  | 'switch'
  | 'test'
  | 'mode'
  | 'sub'
  | 'poke'
  | 'clean'
  | 'error';

export interface CustomAudioMeta {
  slot: CustomVoiceSlot;
  name: string;
  size: number;
  mimeType: string;
  updatedAt: string;
}
export type FontPreset = 'wenkai' | 'maru' | 'misans' | 'xiaowei' | 'custom';
export type CoreSourceId = 'official' | 'liuran001' | 'custom';
export type CoreChannel = 'auto' | 'release' | 'alpha';
export type ProxyLayoutCols = 1 | 2;
export type CoreArchId =
  | 'auto'
  | 'android-arm64-v8'
  | 'android-amd64'
  | 'linux-amd64'
  | 'linux-arm64'
  | 'linux-armv7'
  | 'windows-amd64'
  | 'windows-arm64'
  | 'darwin-arm64'
  | 'darwin-amd64';

export interface BackendProfile {
  id: string;
  name: string;
  protocol: 'http' | 'https';
  host: string;
  port: string;
  secret: string;
  isDemo?: boolean;
}

export interface MihomoVersion {
  version: string;
  meta?: boolean;
  premium?: boolean;
}

export interface TrafficData {
  up: number;
  down: number;
}

export interface TrafficPoint extends TrafficData {
  time: string;
  timestamp: number;
}

export interface MemoryData {
  inuse: number;
  oslimit: number;
}

export interface ProxyDelayHistory {
  time: string;
  delay: number;
}

export interface ProxyItem {
  name: string;
  type: string;
  udp?: boolean;
  xudp?: boolean;
  tfo?: boolean;
  alive?: boolean;
  now?: string;
  all?: string[];
  hidden?: boolean;
  icon?: string;
  testUrl?: string;
  expectedStatus?: string;
  fixed?: string;
  'provider-name'?: string;
  providerName?: string;
  history: ProxyDelayHistory[];
  extra?: Record<string, { alive?: boolean; history?: ProxyDelayHistory[] }>;
}

export interface GroupTestStats {
  success: number;
  fail: number;
  total: number;
  time: string;
}

export interface ProxiesResponse {
  proxies: Record<string, ProxyItem>;
}

export interface ProxyProvider {
  name: string;
  type: string;
  vehicleType: string;
  proxies: ProxyItem[];
  testUrl?: string;
  updatedAt?: string;
  subscriptionInfo?: {
    Upload?: number;
    Download?: number;
    Total?: number;
    Expire?: number;
  };
}

export interface ProxyProvidersResponse {
  providers: Record<string, ProxyProvider>;
}

export interface RuleItem {
  type: string;
  payload: string;
  proxy: string;
  size?: number;
}

export interface RulesResponse {
  rules: RuleItem[];
}

export interface RuleProvider {
  name: string;
  type: string;
  vehicleType: string;
  behavior: string;
  ruleCount: number;
  updatedAt?: string;
  format?: string;
}

export interface RuleProvidersResponse {
  providers: Record<string, RuleProvider>;
}

export interface ConnectionMetadata {
  network: string;
  type: string;
  sourceIP: string;
  destinationIP: string;
  sourcePort: string;
  destinationPort: string;
  host: string;
  dnsMode?: string;
  processPath?: string;
  specialProxy?: string;
  remoteDestination?: string;
  inboundName?: string;
  inboundIP?: string;
  inboundPort?: string;
  sniffHost?: string;
}

export interface ConnectionItem {
  id: string;
  metadata: ConnectionMetadata;
  upload: number;
  download: number;
  start: string;
  chains: string[];
  rule: string;
  rulePayload: string;
  // 面板内部计算字段
  uploadSpeed?: number;
  downloadSpeed?: number;
}

export interface ConnectionsSnapshot {
  downloadTotal: number;
  uploadTotal: number;
  connections: ConnectionItem[] | null;
  memory?: number;
}

export interface LogEntry {
  id: string;
  type: 'debug' | 'info' | 'warning' | 'error';
  payload: string;
  timestamp: string;
}

export interface MihomoConfig {
  port: number;
  'socks-port': number;
  'redir-port': number;
  'tproxy-port': number;
  'mixed-port': number;
  'allow-lan': boolean;
  'bind-address': string;
  mode: ProxyMode;
  'log-level': LogLevel;
  ipv6: boolean;
  'external-controller'?: string;
  tun?: {
    enable: boolean;
    stack?: string;
    device?: string;
    'auto-route'?: boolean;
  };
  listeners?: Array<{
    name?: string;
    type?: string;
    port?: number;
  }>;
  'sniffing'?: boolean;
  'unified-delay'?: boolean;
}

export interface PanelSettings {
  theme: ThemeId;
  fontPreset: FontPreset;
  customFontName: string;
  customFontCssUrl: string;
  customFontDataUrl: string;
  latencyTestUrl: string;
  latencyTimeout: number;
  showParticles: boolean;
  showMascot: boolean;
  mascotMode: MascotMode;
  live2dModelUrl: string;
  voiceEnabled: boolean;
  voiceLang: VoiceLang;
  voicePitch: number; // 0.8 - 1.6
  voiceRate: number; // 0.8 - 1.4
  voiceVolume: number; // 0.2 - 1.0
  customVoiceEnabled: boolean;
  customVoiceUrls: Partial<Record<CustomVoiceSlot, string>>;
  glassOpacity: number; // 0.35 - 0.92
  backgroundBlur: number; // 0 - 24 px
  customWallpaper: string; // dataURL 或 URL，为空则使用内置二次元场景
  customAvatar: string; // dataURL 或 URL，为空则使用内置看板娘
  commanderName: string;
  mascotName: string;
  compactProxyCards: boolean;
  proxyLayoutCols: ProxyLayoutCols;
  swipeNavEnabled: boolean;
  coreSource: CoreSourceId;
  coreChannel: CoreChannel;
  coreArch: CoreArchId;
  customCoreRepo: string;
  customCoreDownloadUrl: string;
  githubMirrorPrefix: string;
  autoRefreshInterval: number; // ms
}

export type MascotMood = 'happy' | 'excited' | 'calm' | 'alert' | 'sleepy' | 'testing';

export type NavTab =
  | 'overview'
  | 'proxies'
  | 'topology'
  | 'subscriptions'
  | 'connections'
  | 'rules'
  | 'logs'
  | 'config';
