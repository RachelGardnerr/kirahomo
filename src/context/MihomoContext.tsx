import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_INITIAL_CONFIG,
  DEMO_PROXY_PROVIDERS,
  DEMO_RULE_PROVIDERS,
  DEMO_RULES,
  DEMO_VERSION,
  DemoSimulator,
  INITIAL_DEMO_LOGS,
  createInitialDemoProxies,
} from '../services/demoData';
import { LIVE2D_PRESET_MODELS } from '../components/RealLive2DLoader';
import { MihomoClient, MihomoHttpError } from '../services/mihomoClient';
import { voiceEngine } from '../services/voiceEngine';
import type {
  BackendProfile,
  ConnectionItem,
  ConnectionsSnapshot,
  CoreChannel,
  GroupTestStats,
  LogEntry,
  LogLevel,
  MascotMood,
  MemoryData,
  MihomoConfig,
  MihomoVersion,
  PanelSettings,
  ProxyItem,
  ProxyMode,
  ProxyProvider,
  RuleItem,
  RuleProvider,
  TrafficData,
  TrafficPoint,
} from '../types/mihomo';
import {
  findNodeProviderName,
  formatClockTime,
  getCommanderName,
  getProxyLatestDelay,
  isProxyGroupType,
  isRealSubscriptionProvider,
  mergeProxiesWithProviders,
} from '../utils/format';

const STORAGE_PROFILES_KEY = 'kirahomo_profiles_v1';
const STORAGE_ACTIVE_PROFILE_KEY = 'kirahomo_active_profile_v1';
const STORAGE_SETTINGS_KEY = 'kirahomo_settings_v1';

const DEFAULT_PROFILES: BackendProfile[] = [
  {
    id: 'demo-starlight',
    name: '✨ 次元演示模式 (Demo)',
    protocol: 'http',
    host: 'demo.kirahomo.local',
    port: '9090',
    secret: '',
    isDemo: true,
  },
  {
    id: 'local-default',
    name: '🏠 本地 Mihomo 内核',
    protocol: 'http',
    host: '127.0.0.1',
    port: '9090',
    secret: '',
    isDemo: false,
  },
];

export const DEFAULT_SETTINGS: PanelSettings = {
  theme: 'starlight',
  fontPreset: 'wenkai',
  customFontName: '',
  customFontCssUrl: '',
  customFontDataUrl: '',
  latencyTestUrl: 'https://www.gstatic.com/generate_204',
  latencyTimeout: 5000,
  showParticles: true,
  showMascot: true,
  mascotMode: 'portrait',
  live2dModelUrl: LIVE2D_PRESET_MODELS[0].url,
  voiceEnabled: false,
  voiceLang: 'zh',
  voicePitch: 1.22,
  voiceRate: 1.06,
  voiceVolume: 0.88,
  customVoiceEnabled: false,
  customVoiceUrls: {},
  glassOpacity: 0.66,
  backgroundBlur: 14,
  customWallpaper: '',
  customAvatar: '',
  commanderName: '指挥官',
  mascotName: 'Kira · 星穹导航员',
  compactProxyCards: false,
  proxyLayoutCols: 1,
  swipeNavEnabled: true,
  coreSource: 'official',
  coreChannel: 'release',
  coreArch: 'auto',
  customCoreRepo: '',
  customCoreDownloadUrl: '',
  githubMirrorPrefix: '',
  subStoreUrl: 'https://sub-store.vercel.app',
  autoRefreshInterval: 1000,
};

export interface ToastNotice {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

interface MascotState {
  mood: MascotMood;
  message: string;
  pulseCount: number;
}

interface SingleDelayTestOptions {
  providerName?: string;
  silent?: boolean;
  testUrl?: string;
  expectedStatus?: string;
}

interface MihomoContextValue {
  // 后端连接
  profiles: BackendProfile[];
  activeProfile: BackendProfile;
  connectionStatus: 'connected' | 'connecting' | 'error';
  connectionError: string | null;
  version: MihomoVersion | null;
  selectProfile: (id: string) => void;
  addProfile: (profile: Omit<BackendProfile, 'id'>) => BackendProfile;
  updateProfile: (profile: BackendProfile) => void;
  deleteProfile: (id: string) => void;
  testBackendConnection: (profile: BackendProfile) => Promise<{ ok: boolean; version?: string; error?: string }>;

  // 实时监控
  traffic: TrafficData;
  trafficHistory: TrafficPoint[];
  memory: MemoryData;
  connections: ConnectionItem[];
  uploadTotal: number;
  downloadTotal: number;
  connectionsPaused: boolean;
  setConnectionsPaused: React.Dispatch<React.SetStateAction<boolean>>;

  // 代理与规则
  proxies: Record<string, ProxyItem>;
  proxyProviders: Record<string, ProxyProvider>;
  rules: RuleItem[];
  ruleProviders: Record<string, RuleProvider>;
  testingNodes: Record<string, boolean>;
  testingGroups: Record<string, boolean>;
  groupTestStats: Record<string, GroupTestStats>;

  // 日志与配置
  logs: LogEntry[];
  logsPaused: boolean;
  setLogsPaused: React.Dispatch<React.SetStateAction<boolean>>;
  clearLogs: () => void;
  config: MihomoConfig | null;

  // 核心操作
  refreshAll: () => Promise<void>;
  switchProxy: (groupName: string, proxyName: string) => Promise<void>;
  testSingleProxyDelay: (proxyName: string, options?: SingleDelayTestOptions) => Promise<number | null>;
  testGroupDelay: (groupName: string) => Promise<GroupTestStats | null>;
  updateProxyProvider: (name: string) => Promise<void>;
  healthCheckProxyProvider: (name: string) => Promise<void>;
  updateAllProxyProviders: () => Promise<void>;
  updateRuleProvider: (name: string) => Promise<void>;
  updateAllRuleProviders: () => Promise<void>;
  closeConnection: (id: string) => Promise<void>;
  closeAllConnections: () => Promise<void>;
  updateConfig: (patch: Partial<MihomoConfig>) => Promise<void>;
  switchMode: (mode: ProxyMode) => Promise<void>;
  reloadConfig: () => Promise<void>;
  flushFakeIp: () => Promise<void>;
  flushDns: () => Promise<void>;
  upgradeGeo: () => Promise<void>;
  upgradeUI: () => Promise<boolean>;
  upgradeCore: (options?: {
    channel?: CoreChannel;
    force?: boolean;
    customUrl?: string;
  }) => Promise<boolean>;
  restartCore: () => Promise<void>;

  // 个性化设置 & 看板娘 & 语音 & Toast
  settings: PanelSettings;
  updateSettings: (patch: Partial<PanelSettings>) => void;
  resetSettings: () => void;
  mascot: MascotState;
  isSpeaking: boolean;
  speakMascot: (message: string, mood?: MascotMood, forceVoice?: boolean) => void;
  pokeMascot: () => void;
  touchMascot: (zone: 'head' | 'ear' | 'body') => void;
  testVoice: () => void;
  toasts: ToastNotice[];
  dismissToast: (id: string) => void;
  notify: (message: string, type?: ToastNotice['type']) => void;
}

const MihomoContext = createContext<MihomoContextValue | null>(null);

function loadStoredProfiles(): BackendProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES_KEY);
    if (!raw) return DEFAULT_PROFILES;
    const parsed = JSON.parse(raw) as BackendProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PROFILES;
    // 确保演示模式始终存在
    if (!parsed.some((p) => p.isDemo)) {
      return [DEFAULT_PROFILES[0], ...parsed];
    }
    return parsed;
  } catch {
    return DEFAULT_PROFILES;
  }
}

function loadStoredSettings(): PanelSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PanelSettings>;
    // 从旧版简笔画 SVG 模式平滑迁移至全新 Kira 多表情 2.5D 精绘立牌
    const migratedMode =
      !parsed.live2dModelUrl && parsed.mascotMode === 'live2d'
        ? 'portrait'
        : parsed.mascotMode || DEFAULT_SETTINGS.mascotMode;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      mascotMode: migratedMode,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function resolveInitialUrlBackend(profiles: BackendProfile[]): {
  profiles: BackendProfile[];
  activeId: string;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const host = params.get('host') || params.get('hostname');
    const port = params.get('port');
    const secret = params.get('secret') || '';
    const httpFlag = params.get('http') || params.get('https');
    if (host) {
      const protocol: 'http' | 'https' =
        httpFlag === 'true' || params.get('protocol') === 'https' || window.location.protocol === 'https:'
          ? 'https'
          : 'http';
      const existing = profiles.find(
        (p) => !p.isDemo && p.host === host && p.port === (port || '9090')
      );
      if (existing) {
        return { profiles, activeId: existing.id };
      }
      const created: BackendProfile = {
        id: `url-${Date.now()}`,
        name: `🔗 ${host}:${port || '9090'}`,
        protocol,
        host,
        port: port || '9090',
        secret,
        isDemo: false,
      };
      return { profiles: [...profiles, created], activeId: created.id };
    }
  } catch {
    // ignore
  }
  const savedActive = localStorage.getItem(STORAGE_ACTIVE_PROFILE_KEY);
  const validSaved = profiles.find((p) => p.id === savedActive);
  return {
    profiles,
    activeId: validSaved ? validSaved.id : profiles[0].id,
  };
}

const POKE_LINES: Array<{ text: string; mood: MascotMood }> = [
  { text: '诶嘿~ 别戳啦，星轨信号要抖动了哦！(⁄ ⁄•⁄ω⁄•⁄ ⁄)', mood: 'excited' },
  { text: '随时待命中！今天想去哪个次元的服务器逛逛呢？✨', mood: 'happy' },
  { text: '悄悄告诉你，点击【代理节点】可以一键全组测速哦~ ⚡', mood: 'happy' },
  { text: '我的猫耳耳机能听见每一个 TCP 数据包的心跳呢！🎧', mood: 'calm' },
  { text: '如果在设置里换上你喜欢的二次元壁纸，我也完全支持哒~ 🌸', mood: 'excited' },
  { text: 'Fake-IP 结界全开中，广告追踪休想靠近一步！🛡️', mood: 'happy' },
];

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await worker(items[idx]);
      }
    })
  );
  return results;
}

function findProviderProxyMeta(
  proxyName: string,
  providers: Record<string, ProxyProvider>
): { item: ProxyItem; providerName?: string } | null {
  const list = Object.values(providers || {});
  for (const prov of list) {
    if ((prov.vehicleType || '').toLowerCase() === 'compatible') continue;
    const found = (prov.proxies || []).find((p) => p?.name === proxyName);
    if (found) {
      return { item: found, providerName: found['provider-name'] || prov.name };
    }
  }
  for (const prov of list) {
    if ((prov.vehicleType || '').toLowerCase() !== 'compatible') continue;
    const found = (prov.proxies || []).find((p) => p?.name === proxyName);
    if (found) {
      return { item: found, providerName: found['provider-name'] || undefined };
    }
  }
  return null;
}

function applyDelayEntriesToProxies(
  prev: Record<string, ProxyItem>,
  updates: Array<{ name: string; delay: number; providerName?: string }>,
  testUrl: string,
  ts: string,
  providersSnapshot: Record<string, ProxyProvider>
): Record<string, ProxyItem> {
  if (updates.length === 0) return prev;
  const next = { ...prev };
  const cleanUrl = (testUrl || '').trim() || 'https://www.gstatic.com/generate_204';

  for (const { name, delay, providerName } of updates) {
    const safeDelay = Number.isFinite(delay) && delay > 0 ? Math.round(delay) : 0;
    const existing = next[name];
    let base: ProxyItem;
    if (existing) {
      base = existing;
    } else {
      const fromProvider = findProviderProxyMeta(name, providersSnapshot);
      base = fromProvider
        ? {
            ...fromProvider.item,
            history: Array.isArray(fromProvider.item.history) ? fromProvider.item.history : [],
            providerName: providerName || fromProvider.providerName,
          }
        : {
            name,
            type: 'Proxy',
            history: [],
            ...(providerName ? { providerName } : {}),
          };
    }

    const prevExtraBucket = base.extra?.[cleanUrl];
    const nextExtraHistory = [
      ...(prevExtraBucket?.history || []).slice(-4),
      { time: ts, delay: safeDelay },
    ];

    next[name] = {
      ...base,
      providerName: base.providerName || providerName,
      alive: safeDelay > 0,
      history: [...(base.history || []).slice(-4), { time: ts, delay: safeDelay }],
      extra: {
        ...(base.extra || {}),
        [cleanUrl]: {
          alive: safeDelay > 0,
          history: nextExtraHistory,
        },
      },
    };
  }
  return next;
}

export const MihomoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialState = useMemo(() => resolveInitialUrlBackend(loadStoredProfiles()), []);
  const [profiles, setProfiles] = useState<BackendProfile[]>(initialState.profiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(initialState.activeId);
  const [settings, setSettings] = useState<PanelSettings>(() => loadStoredSettings());

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) || profiles[0],
    [profiles, activeProfileId]
  );

  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'connecting' | 'error'>('connecting');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [version, setVersion] = useState<MihomoVersion | null>(null);

  const [traffic, setTraffic] = useState<TrafficData>({ up: 0, down: 0 });
  const [trafficHistory, setTrafficHistory] = useState<TrafficPoint[]>([]);
  const [memory, setMemory] = useState<MemoryData>({ inuse: 0, oslimit: 0 });

  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [uploadTotal, setUploadTotal] = useState(0);
  const [downloadTotal, setDownloadTotal] = useState(0);
  const [connectionsPaused, setConnectionsPaused] = useState(false);

  const [proxies, setProxies] = useState<Record<string, ProxyItem>>({});
  const [proxyProviders, setProxyProviders] = useState<Record<string, ProxyProvider>>({});
  const [rules, setRules] = useState<RuleItem[]>([]);
  const [ruleProviders, setRuleProviders] = useState<Record<string, RuleProvider>>({});

  const [testingNodes, setTestingNodes] = useState<Record<string, boolean>>({});
  const [testingGroups, setTestingGroups] = useState<Record<string, boolean>>({});
  const [groupTestStats, setGroupTestStats] = useState<Record<string, GroupTestStats>>({});

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logsPaused, setLogsPaused] = useState(false);
  const [config, setConfig] = useState<MihomoConfig | null>(null);

  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mascot, setMascot] = useState<MascotState>(() => ({
    mood: 'happy',
    message: `欢迎回到星穹观测站，${getCommanderName(settings.commanderName)}！所有星轨代理链路已准备就绪~ ✨`,
    pulseCount: 0,
  }));

  const demoSimRef = useRef<DemoSimulator>(new DemoSimulator());
  const prevConnTrafficRef = useRef<Map<string, { up: number; down: number; time: number }>>(new Map());
  const connectionsPausedRef = useRef(connectionsPaused);
  const logsPausedRef = useRef(logsPaused);
  const settingsRef = useRef(settings);
  const proxiesRef = useRef(proxies);
  const proxyProvidersRef = useRef(proxyProviders);
  const testingNodeCountsRef = useRef<Map<string, number>>(new Map());
  const pokeIndexRef = useRef(0);

  connectionsPausedRef.current = connectionsPaused;
  logsPausedRef.current = logsPaused;
  settingsRef.current = settings;
  proxiesRef.current = proxies;
  proxyProvidersRef.current = proxyProviders;

  const beginTestingNodes = useCallback((names: string[]) => {
    if (names.length === 0) return;
    const unique = Array.from(new Set(names));
    for (const name of unique) {
      testingNodeCountsRef.current.set(name, (testingNodeCountsRef.current.get(name) || 0) + 1);
    }
    setTestingNodes((prev) => {
      const next = { ...prev };
      for (const name of unique) next[name] = true;
      return next;
    });
  }, []);

  const endTestingNodes = useCallback((names: string[]) => {
    if (names.length === 0) return;
    const unique = Array.from(new Set(names));
    const finished: string[] = [];
    for (const name of unique) {
      const left = Math.max(0, (testingNodeCountsRef.current.get(name) || 1) - 1);
      if (left === 0) {
        testingNodeCountsRef.current.delete(name);
        finished.push(name);
      } else {
        testingNodeCountsRef.current.set(name, left);
      }
    }
    if (finished.length > 0) {
      setTestingNodes((prev) => {
        const next = { ...prev };
        for (const name of finished) next[name] = false;
        return next;
      });
    }
  }, []);

  const client = useMemo(
    () => (activeProfile.isDemo ? null : new MihomoClient(activeProfile)),
    [activeProfile]
  );

  // 持久化 profiles 和 settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(profiles));
    } catch {
      // ignore quota error
    }
  }, [profiles]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_PROFILE_KEY, activeProfileId);
    } catch {
      // ignore
    }
  }, [activeProfileId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, type: ToastNotice['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const speakMascot = useCallback(
    (message: string, mood: MascotMood = 'happy', forceVoice = false) => {
      setMascot((prev) => ({
        mood,
        message,
        pulseCount: prev.pulseCount + 1,
      }));
      const cur = settingsRef.current;
      if (forceVoice || cur.voiceEnabled) {
        voiceEngine.speak(message, {
          enabled: true,
          lang: cur.voiceLang,
          pitch: cur.voicePitch,
          rate: cur.voiceRate,
          volume: cur.voiceVolume,
          customVoiceEnabled: cur.customVoiceEnabled,
          customVoiceUrls: cur.customVoiceUrls,
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      }
    },
    []
  );

  const pokeMascot = useCallback(() => {
    const next = POKE_LINES[pokeIndexRef.current % POKE_LINES.length];
    pokeIndexRef.current += 1;
    speakMascot(next.text, next.mood);
  }, [speakMascot]);

  const touchMascot = useCallback(
    (zone: 'head' | 'ear' | 'body') => {
      const commander = getCommanderName(settingsRef.current.commanderName);
      if (zone === 'head') {
        const lines = [
          `诶嘿嘿~ ${commander}摸头好舒服呀，呆毛都要翘起来啦！💗`,
          `被${commander}温柔摸头了！星轨能量瞬间回复 100% 呢~ ✨`,
        ];
        speakMascot(lines[pokeIndexRef.current % lines.length], 'excited');
        pokeIndexRef.current += 1;
        return;
      }
      if (zone === 'ear') {
        const lines = [
          '呀！猫耳耳机很敏感的啦~ 正在接收星轨电波呢！🎧',
          '哔哔~ 猫耳雷达探测到高能二次元波动，延迟极低哦！⚡',
        ];
        speakMascot(lines[pokeIndexRef.current % lines.length], 'happy');
        pokeIndexRef.current += 1;
        return;
      }
      pokeMascot();
    },
    [pokeMascot, speakMascot]
  );

  const testVoice = useCallback(() => {
    const cur = settingsRef.current;
    const commander = getCommanderName(cur.commanderName);
    const msg = `${commander}你好！我是星穹导航员 Kira，语音播报系统运行正常哦~ ✨`;
    setMascot((prev) => ({
      mood: 'excited',
      message: msg,
      pulseCount: prev.pulseCount + 1,
    }));
    voiceEngine.speak(msg, {
      enabled: true,
      lang: cur.voiceLang,
      pitch: cur.voicePitch,
      rate: cur.voiceRate,
      volume: cur.voiceVolume,
      customVoiceEnabled: cur.customVoiceEnabled,
      customVoiceUrls: cur.customVoiceUrls,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onSource: (source) => {
        if (source === 'custom') {
          notify('正在播放你的自定义声音文件 🎵', 'success');
        } else if (source === 'bundled-ja') {
          notify('正在播放内置日语二次元萌音声线 (Nanami) 🇯🇵', 'success');
        } else if (source === 'native-android') {
          notify('已通过 Android 原生语音引擎播报 🔊', 'success');
        } else if (source === 'online-tts') {
          notify('系统缺少本地语音包，已自动启用云端语音播报 ☁️', 'info');
        } else if (source === 'chime') {
          notify('当前环境未检测到可用语音引擎，已触发星光提示音（可上传自定义声音文件）', 'warning');
        } else if (source === 'none') {
          notify('播放被浏览器静音策略拦截，请调大媒体音量后重试', 'warning');
        }
      },
    });
  }, [notify]);

  const appendTrafficPoint = useCallback((data: TrafficData) => {
    setTraffic(data);
    const point: TrafficPoint = {
      up: data.up,
      down: data.down,
      time: formatClockTime(),
      timestamp: Date.now(),
    };
    setTrafficHistory((prev) => {
      const next = [...prev, point];
      return next.length > 60 ? next.slice(next.length - 60) : next;
    });
  }, []);

  const applyConnectionsSnapshot = useCallback((snapshot: ConnectionsSnapshot) => {
    setUploadTotal(snapshot.uploadTotal || 0);
    setDownloadTotal(snapshot.downloadTotal || 0);
    if (typeof snapshot.memory === 'number' && snapshot.memory > 0) {
      setMemory((prev) => ({ ...prev, inuse: snapshot.memory! }));
    }
    if (connectionsPausedRef.current) return;

    const now = Date.now();
    const rawList = snapshot.connections || [];
    const nextMap = new Map<string, { up: number; down: number; time: number }>();

    const enriched: ConnectionItem[] = rawList.map((conn) => {
      const prev = prevConnTrafficRef.current.get(conn.id);
      let upSpeed = conn.uploadSpeed ?? 0;
      let downSpeed = conn.downloadSpeed ?? 0;

      if (prev && conn.uploadSpeed === undefined) {
        const dt = Math.max(0.2, (now - prev.time) / 1000);
        upSpeed = Math.max(0, Math.round((conn.upload - prev.up) / dt));
        downSpeed = Math.max(0, Math.round((conn.download - prev.down) / dt));
      }

      nextMap.set(conn.id, { up: conn.upload, down: conn.download, time: now });
      return {
        ...conn,
        uploadSpeed: upSpeed,
        downloadSpeed: downSpeed,
      };
    });

    prevConnTrafficRef.current = nextMap;
    setConnections(enriched);
  }, []);

  // 拉取静态数据（版本、代理、规则、配置）
  const refreshAll = useCallback(async () => {
    if (activeProfile.isDemo) {
      setConnectionStatus('connected');
      setConnectionError(null);
      setVersion(DEMO_VERSION);
      setProxies((prev) =>
        Object.keys(prev).length > 0
          ? prev
          : mergeProxiesWithProviders(
              createInitialDemoProxies().proxies,
              DEMO_PROXY_PROVIDERS.providers
            )
      );
      setProxyProviders(DEMO_PROXY_PROVIDERS.providers);
      setRules(DEMO_RULES.rules);
      setRuleProviders(DEMO_RULE_PROVIDERS.providers);
      setConfig((prev) => prev || DEMO_INITIAL_CONFIG);
      return;
    }

    if (!client) return;
    setConnectionStatus('connecting');
    setConnectionError(null);

    try {
      // 并行拉取 /proxies 与 /providers/proxies（兼容 Mihomo v1.19.28+ 不再将 provider 节点并入 /proxies）
      const [ver, px, cfg, rl, pProv, rProv] = await Promise.all([
        client.getVersion(),
        client.getProxies(),
        client.getConfigs(),
        client.getRules(),
        client
          .getProxyProviders()
          .catch(() => ({ providers: {} as Record<string, ProxyProvider> })),
        client
          .getRuleProviders()
          .catch(() => ({ providers: {} as Record<string, RuleProvider> })),
      ]);

      const rawProviders = pProv.providers || {};
      const mergedProxies = mergeProxiesWithProviders(px.proxies || {}, rawProviders);

      setVersion(ver);
      setProxyProviders(rawProviders);
      setProxies(mergedProxies);
      setConfig(cfg);
      setRules(rl.rules || []);
      setRuleProviders(rProv.providers || {});
      setConnectionStatus('connected');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '无法连接到 Mihomo 后端';
      setConnectionStatus('error');
      setConnectionError(msg);
      speakMascot('唔……连接到后端失败了，请检查 API 地址、端口或 Secret 密钥哦！', 'alert');
    }
  }, [activeProfile.isDemo, client, speakMascot]);

  // 切换后端时重置并建立实时流
  useEffect(() => {
    setTrafficHistory([]);
    setConnections([]);
    setGroupTestStats({});
    prevConnTrafficRef.current.clear();

    if (activeProfile.isDemo) {
      demoSimRef.current = new DemoSimulator();
      setVersion(DEMO_VERSION);
      setProxies(
        mergeProxiesWithProviders(
          createInitialDemoProxies().proxies,
          DEMO_PROXY_PROVIDERS.providers
        )
      );
      setProxyProviders(DEMO_PROXY_PROVIDERS.providers);
      setRules(DEMO_RULES.rules);
      setRuleProviders(DEMO_RULE_PROVIDERS.providers);
      setConfig(DEMO_INITIAL_CONFIG);
      setLogs(INITIAL_DEMO_LOGS);
      setConnectionStatus('connected');
      setConnectionError(null);

      // 预先填充 24 个平滑的初始采样点，让折线图首屏就很好看
      const initialPoints: TrafficPoint[] = [];
      const now = Date.now();
      for (let i = 24; i >= 1; i--) {
        const wave = 0.7 + 0.45 * Math.sin(i * 0.45) + 0.25 * Math.cos(i * 0.8);
        initialPoints.push({
          up: Math.floor(240_000 * wave + Math.random() * 140_000),
          down: Math.floor(3_200_000 * wave + Math.random() * 1_600_000),
          time: formatClockTime(new Date(now - i * 1000)),
          timestamp: now - i * 1000,
        });
      }
      setTrafficHistory(initialPoints);

      const first = demoSimRef.current.tick();
      appendTrafficPoint(first.traffic);
      setMemory(first.memory);
      applyConnectionsSnapshot(first.connections);

      const timer = window.setInterval(() => {
        const tickData = demoSimRef.current.tick();
        appendTrafficPoint(tickData.traffic);
        setMemory(tickData.memory);
        applyConnectionsSnapshot(tickData.connections);
        if (tickData.log && !logsPausedRef.current) {
          setLogs((prev) => [tickData.log!, ...prev].slice(0, 300));
        }
      }, 1000);

      return () => window.clearInterval(timer);
    }

    // 真实 Mihomo 后端模式
    setLogs([]);
    setProxies({});
    setProxyProviders({});
    setRules([]);
    refreshAll();

    if (!client) return;

    const cleanups: Array<() => void> = [];
    try {
      cleanups.push(
        client.subscribeTraffic((data) => {
          appendTrafficPoint(data);
        })
      );
      cleanups.push(
        client.subscribeMemory((data) => {
          setMemory(data);
        })
      );
      cleanups.push(
        client.subscribeConnections((snap) => {
          applyConnectionsSnapshot(snap);
        })
      );
      cleanups.push(
        client.subscribeLogs(config?.['log-level'] || 'info', (entry) => {
          if (logsPausedRef.current) return;
          setLogs((prev) =>
            [
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                type: entry.type,
                payload: entry.payload,
                timestamp: formatClockTime(),
              },
              ...prev,
            ].slice(0, 400)
          );
        })
      );
    } catch {
      // ignore websocket init error
    }

    return () => {
      cleanups.forEach((fn) => {
        try {
          fn();
        } catch {
          // ignore
        }
      });
    };
  }, [activeProfile, client, appendTrafficPoint, applyConnectionsSnapshot, refreshAll]);

  // 核心动作
  const switchProxy = useCallback(
    async (groupName: string, proxyName: string) => {
      if (activeProfile.isDemo) {
        setProxies((prev) => {
          const targetGroup = prev[groupName];
          if (!targetGroup) return prev;
          const targetNode = prev[proxyName];
          const delay =
            getProxyLatestDelay(targetNode, settingsRef.current.latencyTestUrl) ?? 35;
          return {
            ...prev,
            [groupName]: {
              ...targetGroup,
              now: proxyName,
              history: [{ time: new Date().toISOString(), delay }],
            },
          };
        });
        notify(`已将「${groupName}」切换至 ${proxyName}`, 'success');
        speakMascot(`星轨已切换！「${groupName}」现在正通过「${proxyName}」传送数据~ ✨`, 'excited');
        return;
      }

      if (!client) return;
      try {
        await client.selectProxy(groupName, proxyName);
        setProxies((prev) => {
          const grp = prev[groupName];
          if (!grp) return prev;
          return { ...prev, [groupName]: { ...grp, now: proxyName } };
        });
        notify(`已切换「${groupName}」→ ${proxyName}`, 'success');
        speakMascot(`切换完成！「${groupName}」已连接到「${proxyName}」✨`, 'excited');
      } catch (err) {
        notify(`切换失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
        speakMascot('切换节点好像遇到一点阻力，再试一次看看吧！', 'alert');
      }
    },
    [activeProfile.isDemo, client, notify, speakMascot]
  );

  const testSingleProxyDelay = useCallback(
    async (proxyName: string, options?: SingleDelayTestOptions): Promise<number | null> => {
      const silent = Boolean(options?.silent);
      // 防止手动快速连点同一节点重复发请求
      if (!silent && (testingNodeCountsRef.current.get(proxyName) || 0) > 0) {
        return null;
      }

      const existingInitial = proxiesRef.current[proxyName];
      const isGroupInitial = Boolean(existingInitial && isProxyGroupType(existingInitial.type));
      let resolvedProvider =
        options?.providerName ||
        (!isGroupInitial
          ? findNodeProviderName(proxyName, proxiesRef.current, proxyProvidersRef.current)
          : undefined);

      const providerTestUrl = resolvedProvider
        ? (proxyProvidersRef.current[resolvedProvider]?.testUrl || '').trim()
        : '';
      const testUrl =
        (options?.testUrl || '').trim() ||
        (existingInitial?.testUrl || '').trim() ||
        providerTestUrl ||
        (settingsRef.current.latencyTestUrl || '').trim() ||
        'https://www.gstatic.com/generate_204';
      const expectedStatus =
        (options?.expectedStatus || existingInitial?.expectedStatus || '').trim() || undefined;
      const timeout = settingsRef.current.latencyTimeout || 5000;

      beginTestingNodes([proxyName]);
      try {
        if (activeProfile.isDemo) {
          await new Promise((r) => setTimeout(r, 240 + Math.random() * 380));
          const existing = proxiesRef.current[proxyName];
          const isGroup = Boolean(existing && isProxyGroupType(existing.type));
          const simulated =
            proxyName === 'REJECT' || proxyName === 'REJECT-DROP'
              ? 0
              : proxyName === 'DIRECT'
              ? 10 + Math.floor(Math.random() * 14)
              : isGroup
              ? 24 + Math.floor(Math.random() * 38)
              : proxyName.includes('香港')
              ? 22 + Math.floor(Math.random() * 26)
              : proxyName.includes('日本') || proxyName.includes('东京') || proxyName.includes('大阪')
              ? 42 + Math.floor(Math.random() * 34)
              : proxyName.includes('台北') || proxyName.includes('新加坡') || proxyName.includes('首尔')
              ? 55 + Math.floor(Math.random() * 48)
              : 135 + Math.floor(Math.random() * 120);

          const ts = new Date().toISOString();
          setProxies((prev) =>
            applyDelayEntriesToProxies(
              prev,
              [{ name: proxyName, delay: simulated, providerName: resolvedProvider }],
              testUrl,
              ts,
              proxyProvidersRef.current
            )
          );
          if (!silent) {
            if (simulated > 0) {
              notify(`「${proxyName}」测速成功：${simulated} ms`, 'success');
              if (simulated < 60) {
                speakMascot(`哇！「${proxyName}」只要 ${simulated}ms，飞一般的光速呢！⚡`, 'excited');
              }
            } else {
              notify(`「${proxyName}」测速超时或不可用`, 'warning');
            }
          }
          return simulated;
        }

        if (!client) return null;

        const isGroup = isGroupInitial;
        const isNotFoundErr = (err: unknown) =>
          err instanceof MihomoHttpError && err.status === 404;
        const isFallbackableEndpointErr = (err: unknown) =>
          err instanceof MihomoHttpError &&
          (err.status === 400 ||
            err.status === 404 ||
            err.status === 405 ||
            err.status === 500 ||
            err.status === 501);

        let delay = 0;

        if (!isGroup && resolvedProvider) {
          // Mihomo v1.19.28+ Provider 单节点优先走 /providers/proxies/{provider}/{proxy}/healthcheck
          try {
            const res = await client.testProviderProxyDelay(
              resolvedProvider,
              proxyName,
              testUrl,
              timeout,
              expectedStatus
            );
            if (res && typeof res.delay === 'number') {
              delay = res.delay > 0 ? res.delay : 0;
            } else {
              // 兼容部分内核返回 204 无 body 的情况，回退至 /proxies/{name}/delay
              const fallbackRes = await client.testProxyDelay(
                proxyName,
                testUrl,
                timeout,
                expectedStatus
              );
              delay =
                typeof fallbackRes?.delay === 'number' && fallbackRes.delay > 0
                  ? fallbackRes.delay
                  : 0;
            }
          } catch (err) {
            if (isFallbackableEndpointErr(err)) {
              const fallbackRes = await client.testProxyDelay(
                proxyName,
                testUrl,
                timeout,
                expectedStatus
              );
              delay =
                typeof fallbackRes?.delay === 'number' && fallbackRes.delay > 0
                  ? fallbackRes.delay
                  : 0;
            } else {
              throw err;
            }
          }
        } else {
          try {
            const res = await client.testProxyDelay(proxyName, testUrl, timeout, expectedStatus);
            delay = typeof res?.delay === 'number' && res.delay > 0 ? res.delay : 0;
          } catch (err) {
            if (isNotFoundErr(err) && !isGroup) {
              // 兜底：若该单节点来自 proxy-providers（但尚未在本地找到归属），拉取一次 providers 后走 healthcheck
              let providersMap = proxyProvidersRef.current;
              let matchedProv = findNodeProviderName(proxyName, proxiesRef.current, providersMap);
              if (!matchedProv) {
                const fresh = await client.getProxyProviders().catch(() => null);
                if (fresh?.providers) {
                  providersMap = fresh.providers;
                  proxyProvidersRef.current = fresh.providers;
                  setProxyProviders(fresh.providers);
                  const merged = mergeProxiesWithProviders(proxiesRef.current, fresh.providers);
                  proxiesRef.current = merged;
                  setProxies(merged);
                  matchedProv = findNodeProviderName(proxyName, merged, fresh.providers);
                }
              }
              if (matchedProv) {
                resolvedProvider = matchedProv;
                const provRes = await client.testProviderProxyDelay(
                  matchedProv,
                  proxyName,
                  testUrl,
                  timeout,
                  expectedStatus
                );
                delay =
                  typeof provRes?.delay === 'number' && provRes.delay > 0 ? provRes.delay : 0;
              } else {
                throw err;
              }
            } else {
              throw err;
            }
          }
        }

        const ts = new Date().toISOString();
        setProxies((prev) =>
          applyDelayEntriesToProxies(
            prev,
            [{ name: proxyName, delay, providerName: resolvedProvider }],
            testUrl,
            ts,
            proxyProvidersRef.current
          )
        );
        if (!silent) {
          if (delay > 0) {
            notify(`「${proxyName}」测速成功：${delay} ms`, 'success');
            if (delay < 80) {
              speakMascot(`哇！「${proxyName}」只要 ${delay}ms，飞一般的光速呢！⚡`, 'excited');
            }
          } else {
            notify(`「${proxyName}」测速超时或不可用`, 'warning');
          }
        }
        return delay;
      } catch (err) {
        const ts = new Date().toISOString();
        setProxies((prev) =>
          applyDelayEntriesToProxies(
            prev,
            [{ name: proxyName, delay: 0, providerName: resolvedProvider }],
            testUrl,
            ts,
            proxyProvidersRef.current
          )
        );
        if (!silent) {
          const detail =
            err instanceof MihomoHttpError && err.status !== 503 && err.status !== 504
              ? ` (HTTP ${err.status})`
              : '';
          notify(`「${proxyName}」测速超时或失败${detail}`, 'warning');
        }
        return 0;
      } finally {
        endTestingNodes([proxyName]);
      }
    },
    [
      activeProfile.isDemo,
      beginTestingNodes,
      client,
      endTestingNodes,
      notify,
      speakMascot,
    ]
  );

  const testGroupDelay = useCallback(
    async (groupName: string): Promise<GroupTestStats | null> => {
      const group = proxiesRef.current[groupName];
      const members = Array.from(new Set(group?.all || []));
      if (!group || members.length === 0) {
        notify(`「${groupName}」暂无可测速节点`, 'info');
        return null;
      }

      // 优先遵循策略组在 Mihomo 中配置的 testUrl / expectedStatus（核心控制模式），未配置时回退到面板测速设置
      const testUrl =
        (group.testUrl || '').trim() ||
        (settingsRef.current.latencyTestUrl || '').trim() ||
        'https://www.gstatic.com/generate_204';
      const expectedStatus = (group.expectedStatus || '').trim() || undefined;
      const timeout = settingsRef.current.latencyTimeout || 5000;

      setTestingGroups((prev) => ({ ...prev, [groupName]: true }));
      beginTestingNodes(members);
      speakMascot(`正在向「${groupName}」全部 ${members.length} 个节点发射星光测速脉冲~ ⚡`, 'testing');

      const reportGroupStats = (finalResults: Record<string, number>): GroupTestStats => {
        let success = 0;
        let fail = 0;
        for (const name of members) {
          if ((finalResults[name] ?? 0) > 0) {
            success += 1;
          } else {
            fail += 1;
          }
        }
        const stats: GroupTestStats = {
          success,
          fail,
          total: members.length,
          time: new Date().toISOString(),
        };
        setGroupTestStats((prev) => ({ ...prev, [groupName]: stats }));

        if (fail === 0) {
          notify(`「${groupName}」全组测速完成：成功 ${success} 个，失败 0 个`, 'success');
          speakMascot(
            `「${groupName}」全组测速大功告成！成功 ${success} 个，失败 0 个，挑选一颗最亮的星轨吧~ 🌟`,
            'happy'
          );
        } else if (success > 0) {
          notify(`「${groupName}」全组测速完成：成功 ${success} 个，失败 ${fail} 个`, 'warning');
          speakMascot(
            `「${groupName}」测速完成！成功 ${success} 个，失败 ${fail} 个，超时节点已为你标出哦~ ✨`,
            'happy'
          );
        } else {
          notify(`「${groupName}」全组测速失败：成功 0 个，失败 ${fail} 个`, 'error');
          speakMascot(
            `唔……「${groupName}」全部节点均超时（成功 0 个，失败 ${fail} 个），请检查网络或测速 URL 哦！`,
            'alert'
          );
        }
        return stats;
      };

      try {
        const finalResults: Record<string, number> = {};

        if (activeProfile.isDemo) {
          const pairs = await runWithConcurrency(members, 8, async (name) => {
            const d = await testSingleProxyDelay(name, {
              silent: true,
              testUrl,
              expectedStatus,
            });
            return [name, d && d > 0 ? d : 0] as const;
          });
          for (const [name, d] of pairs) {
            finalResults[name] = d;
          }
          return reportGroupStats(finalResults);
        }

        if (!client) return null;

        // 若尚未加载 providers，先补拉一次以保证单节点元数据与 providerName 完整
        if (Object.keys(proxyProvidersRef.current).length === 0) {
          const freshProviders = await client.getProxyProviders().catch(() => null);
          if (freshProviders?.providers && Object.keys(freshProviders.providers).length > 0) {
            proxyProvidersRef.current = freshProviders.providers;
            setProxyProviders(freshProviders.providers);
            const merged = mergeProxiesWithProviders(proxiesRef.current, freshProviders.providers);
            proxiesRef.current = merged;
            setProxies(merged);
          }
        }

        const builtinSkipSet = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE']);
        const singleNodeMembers = members.filter((name) => {
          if (builtinSkipSet.has(name.toUpperCase())) return false;
          const item = proxiesRef.current[name];
          return !(item && isProxyGroupType(item.type));
        });

        try {
          const resultMap =
            (await client.testGroupDelay(groupName, testUrl, timeout, expectedStatus)) || {};
          const ts = new Date().toISOString();
          const immediateUpdates: Array<{ name: string; delay: number }> = [];

          for (const [nodeName, rawDelay] of Object.entries(resultMap)) {
            const delay = typeof rawDelay === 'number' && rawDelay > 0 ? rawDelay : 0;
            finalResults[nodeName] = delay;
            if (delay > 0) {
              immediateUpdates.push({ name: nodeName, delay });
            }
          }

          if (immediateUpdates.length > 0) {
            setProxies((prev) =>
              applyDelayEntriesToProxies(
                prev,
                immediateUpdates,
                testUrl,
                ts,
                proxyProvidersRef.current
              )
            );
          }

          // 安全兜底：若策略组包含单节点，但 /group/:name/delay 仅返回了嵌套策略组而没有任何单节点结果，则自动并发补测所有单节点
          const singleSucceededCount = singleNodeMembers.filter(
            (name) => (finalResults[name] ?? 0) > 0
          ).length;

          if (singleNodeMembers.length > 0 && singleSucceededCount === 0) {
            const probed = await runWithConcurrency(singleNodeMembers, 8, async (name) => {
              const d = await testSingleProxyDelay(name, {
                silent: true,
                testUrl,
                expectedStatus,
              });
              return [name, d && d > 0 ? d : 0] as const;
            });
            for (const [name, d] of probed) {
              finalResults[name] = d;
            }
          }

          // 将本组中未返回正延迟的其余成员统一标记为超时 (delay: 0)，避免保留过期延迟或一直显示“未测速”
          const failedUpdates: Array<{ name: string; delay: number }> = [];
          for (const name of members) {
            if (!((finalResults[name] ?? 0) > 0)) {
              finalResults[name] = 0;
              failedUpdates.push({ name, delay: 0 });
            }
          }
          if (failedUpdates.length > 0) {
            const failTs = new Date().toISOString();
            setProxies((prev) =>
              applyDelayEntriesToProxies(
                prev,
                failedUpdates,
                testUrl,
                failTs,
                proxyProvidersRef.current
              )
            );
          }
        } catch (err) {
          if (err instanceof MihomoHttpError && err.status === 504) {
            // Mihomo 返回 504 表示组内全部节点均超时，统一标记失败
            const failTs = new Date().toISOString();
            const failedUpdates = members.map((name) => {
              finalResults[name] = 0;
              return { name, delay: 0 };
            });
            setProxies((prev) =>
              applyDelayEntriesToProxies(
                prev,
                failedUpdates,
                testUrl,
                failTs,
                proxyProvidersRef.current
              )
            );
          } else {
            // 降级为逐节点限流并发测速（支持单节点 provider healthcheck 与嵌套策略组）
            const probed = await runWithConcurrency(members, 8, async (name) => {
              const d = await testSingleProxyDelay(name, {
                silent: true,
                testUrl,
                expectedStatus,
              });
              return [name, d && d > 0 ? d : 0] as const;
            });
            for (const [name, d] of probed) {
              finalResults[name] = d;
            }
          }
        }

        // 同步策略组最新的自动选中项（如 URLTest / Fallback 测速后切换了最快节点）
        const freshGroup = await client.getProxy(groupName).catch(() => null);
        if (freshGroup) {
          setProxies((prev) => {
            const cur = prev[groupName];
            if (!cur) return prev;
            return {
              ...prev,
              [groupName]: {
                ...cur,
                now: freshGroup.now ?? cur.now,
                fixed: freshGroup.fixed,
              },
            };
          });
        }

        return reportGroupStats(finalResults);
      } finally {
        endTestingNodes(members);
        setTestingGroups((prev) => ({ ...prev, [groupName]: false }));
      }
    },
    [
      activeProfile.isDemo,
      beginTestingNodes,
      client,
      endTestingNodes,
      notify,
      speakMascot,
      testSingleProxyDelay,
    ]
  );

  const updateProxyProvider = useCallback(
    async (name: string) => {
      if (activeProfile.isDemo) {
        await new Promise((r) => setTimeout(r, 500));
        setProxyProviders((prev) => ({
          ...prev,
          [name]: { ...prev[name], updatedAt: new Date().toISOString() },
        }));
        notify(`机场订阅「${name}」已更新`, 'success');
        speakMascot(`订阅「${name}」的星图已经同步到最新版本啦~ ✨`, 'happy');
        return;
      }
      if (!client) return;
      try {
        await client.updateProxyProvider(name);
        await refreshAll();
        notify(`机场订阅「${name}」更新成功`, 'success');
        speakMascot(`订阅「${name}」已成功拉取最新节点！✨`, 'happy');
      } catch (err) {
        notify(`更新失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
      }
    },
    [activeProfile.isDemo, client, notify, refreshAll, speakMascot]
  );

  const healthCheckProxyProvider = useCallback(
    async (name: string) => {
      speakMascot(`正在为订阅「${name}」执行星光健康检查~ ⚡`, 'testing');
      if (activeProfile.isDemo) {
        await new Promise((r) => setTimeout(r, 600));
        notify(`订阅「${name}」健康检查完成`, 'success');
        speakMascot(`订阅「${name}」所有节点健康状况良好！🌟`, 'happy');
        return;
      }
      if (!client) return;
      try {
        await client.healthCheckProxyProvider(name);
        await refreshAll();
        notify(`订阅「${name}」健康检查完成`, 'success');
        speakMascot(`订阅「${name}」延迟体检完毕！✨`, 'happy');
      } catch (err) {
        notify(`健康检查失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
      }
    },
    [activeProfile.isDemo, client, notify, refreshAll, speakMascot]
  );

  const updateAllProxyProviders = useCallback(async () => {
    const targets = Object.values(proxyProviders).filter((p) => isRealSubscriptionProvider(p));
    if (targets.length === 0) {
      notify('当前没有可更新的外部订阅', 'info');
      return;
    }
    speakMascot(`正在同步全部 ${targets.length} 个机场订阅，请稍候~ ✨`, 'testing');
    if (activeProfile.isDemo) {
      await new Promise((r) => setTimeout(r, 650));
      const ts = new Date().toISOString();
      setProxyProviders((prev) => {
        const next = { ...prev };
        targets.forEach((t) => {
          if (next[t.name]) next[t.name] = { ...next[t.name], updatedAt: ts };
        });
        return next;
      });
      notify(`已更新全部 ${targets.length} 个订阅`, 'success');
      speakMascot('全部订阅同步完毕，节点星图已焕然一新！🌟', 'excited');
      return;
    }
    if (!client) return;
    const results = await Promise.allSettled(
      targets.map((t) => client.updateProxyProvider(t.name))
    );
    await refreshAll();
    const okCount = results.filter((r) => r.status === 'fulfilled').length;
    notify(`订阅批量更新完成：成功 ${okCount}/${targets.length}`, okCount === targets.length ? 'success' : 'warning');
    speakMascot(`订阅批量同步完成（${okCount}/${targets.length}）！✨`, 'happy');
  }, [activeProfile.isDemo, client, notify, proxyProviders, refreshAll, speakMascot]);

  const updateRuleProvider = useCallback(
    async (name: string) => {
      if (activeProfile.isDemo) {
        await new Promise((r) => setTimeout(r, 450));
        setRuleProviders((prev) => ({
          ...prev,
          [name]: { ...prev[name], updatedAt: new Date().toISOString() },
        }));
        notify(`规则集「${name}」已刷新`, 'success');
        return;
      }
      if (!client) return;
      try {
        await client.updateRuleProvider(name);
        await refreshAll();
        notify(`规则集「${name}」更新成功`, 'success');
      } catch (err) {
        notify(`更新失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
      }
    },
    [activeProfile.isDemo, client, notify, refreshAll]
  );

  const updateAllRuleProviders = useCallback(async () => {
    const targets = Object.values(ruleProviders);
    if (targets.length === 0) {
      notify('当前没有可更新的规则集合', 'info');
      return;
    }
    speakMascot(`正在刷新全部 ${targets.length} 个分流规则结界~ 🛡️`, 'testing');
    if (activeProfile.isDemo) {
      await new Promise((r) => setTimeout(r, 550));
      const ts = new Date().toISOString();
      setRuleProviders((prev) => {
        const next = { ...prev };
        targets.forEach((t) => {
          if (next[t.name]) next[t.name] = { ...next[t.name], updatedAt: ts };
        });
        return next;
      });
      notify(`已更新全部 ${targets.length} 个规则集合`, 'success');
      speakMascot('所有分流规则结界都已更新至最新状态！✨', 'happy');
      return;
    }
    if (!client) return;
    const results = await Promise.allSettled(
      targets.map((t) => client.updateRuleProvider(t.name))
    );
    await refreshAll();
    const okCount = results.filter((r) => r.status === 'fulfilled').length;
    notify(`规则集合批量更新完成：成功 ${okCount}/${targets.length}`, okCount === targets.length ? 'success' : 'warning');
  }, [activeProfile.isDemo, client, notify, refreshAll, ruleProviders, speakMascot]);

  const closeConnection = useCallback(
    async (id: string) => {
      if (activeProfile.isDemo) {
        demoSimRef.current.closeConnection(id);
        setConnections((prev) => prev.filter((c) => c.id !== id));
        notify('已断开指定连接', 'info');
        return;
      }
      if (!client) return;
      try {
        await client.closeConnection(id);
        setConnections((prev) => prev.filter((c) => c.id !== id));
        notify('已关闭该连接', 'info');
      } catch (err) {
        notify(`断开失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
      }
    },
    [activeProfile.isDemo, client, notify]
  );

  const closeAllConnections = useCallback(async () => {
    if (activeProfile.isDemo) {
      demoSimRef.current.closeAllConnections();
      setConnections([]);
      notify('已关闭所有活跃连接', 'success');
      speakMascot('全连接净化完毕！空气一下子清新了许多呢~ 🌸', 'calm');
      return;
    }
    if (!client) return;
    try {
      await client.closeAllConnections();
      setConnections([]);
      notify('已关闭全部连接', 'success');
      speakMascot('全部活跃连接已经安全断开啦！✨', 'calm');
    } catch (err) {
      notify(`操作失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
    }
  }, [activeProfile.isDemo, client, notify, speakMascot]);

  const updateConfig = useCallback(
    async (patch: Partial<MihomoConfig>) => {
      if (activeProfile.isDemo) {
        setConfig((prev) => (prev ? { ...prev, ...patch } : prev));
        notify('内核配置已更新 (演示)', 'success');
        return;
      }
      if (!client) return;
      try {
        await client.patchConfigs(patch);
        const latest = await client.getConfigs();
        setConfig(latest);
        notify('Mihomo 配置已生效', 'success');
      } catch (err) {
        notify(`修改配置失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
      }
    },
    [activeProfile.isDemo, client, notify]
  );

  const switchMode = useCallback(
    async (mode: ProxyMode) => {
      await updateConfig({ mode });
      const labels: Record<ProxyMode, string> = {
        rule: '规则分流模式',
        global: '全局星轨模式',
        direct: '直连清风模式',
      };
      const commander = getCommanderName(settingsRef.current.commanderName);
      speakMascot(`结界切换为【${labels[mode]}】！一切听从${commander}安排~ ✨`, 'happy');
    },
    [updateConfig, speakMascot]
  );

  const reloadConfig = useCallback(async () => {
    if (activeProfile.isDemo) {
      notify('演示配置重载完成', 'success');
      speakMascot('配置魔法阵重新绘制完成啦！✨', 'happy');
      return;
    }
    if (!client) return;
    try {
      await client.reloadConfigs(true);
      await refreshAll();
      notify('配置重载成功', 'success');
      speakMascot('Mihomo 配置重新加载完成！', 'happy');
    } catch (err) {
      notify(`重载失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
    }
  }, [activeProfile.isDemo, client, notify, refreshAll, speakMascot]);

  const flushFakeIp = useCallback(async () => {
    if (activeProfile.isDemo) {
      notify('Fake-IP 缓存已清理 (演示)', 'success');
      speakMascot('Fake-IP 记忆水晶擦拭得闪闪发亮啦！💎', 'happy');
      return;
    }
    if (!client) return;
    try {
      await client.flushFakeIpCache();
      notify('Fake-IP 缓存已清空', 'success');
      speakMascot('Fake-IP 缓存清空完毕~', 'happy');
    } catch (err) {
      notify(`清理失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
    }
  }, [activeProfile.isDemo, client, notify, speakMascot]);

  const flushDns = useCallback(async () => {
    if (activeProfile.isDemo) {
      notify('DNS 缓存已清理 (演示)', 'success');
      return;
    }
    if (!client) return;
    try {
      await client.flushDnsCache();
      notify('DNS 缓存已清空', 'success');
    } catch (err) {
      notify(`清理失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
    }
  }, [activeProfile.isDemo, client, notify]);

  const upgradeGeo = useCallback(async () => {
    if (activeProfile.isDemo) {
      notify('GEO 数据库已是最新版本 (演示)', 'success');
      speakMascot('星图 GEO 数据库同步完毕，坐标精准无误！🗺️', 'excited');
      return;
    }
    if (!client) return;
    try {
      await client.upgradeGeo();
      notify('GEO 数据库更新指令已发送', 'success');
    } catch (err) {
      notify(`更新失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
    }
  }, [activeProfile.isDemo, client, notify, speakMascot]);

  const upgradeUI = useCallback(async (): Promise<boolean> => {
    speakMascot('正在通知 Mihomo 从远程仓库拉取最新面板文件，稍等一下哦~ ✨', 'testing');
    if (activeProfile.isDemo) {
      await new Promise((r) => setTimeout(r, 900));
      notify('演示模式：已模拟调用 POST /upgrade/ui 更新面板完成', 'success');
      speakMascot('演示面板更新成功！连接真实 Mihomo 后端后即可真正热更新面板哦~ 🌟', 'excited');
      return true;
    }
    if (!client) return false;
    try {
      await client.upgradeUI();
      notify('面板已通过 Mihomo 更新完成！即将刷新页面生效', 'success');
      speakMascot('哇~ 最新版 KiraHomo 面板拉取完成啦！刷新页面即可焕然一新✨', 'excited');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '未知错误';
      if (msg.includes('404')) {
        notify('当前 Mihomo 内核不支持 /upgrade/ui，或未在 config.yaml 配置 external-ui-url', 'warning');
      } else {
        notify(`更新面板失败: ${msg}`, 'error');
      }
      speakMascot('面板更新遇到一点小问题，请检查 config.yaml 是否配置了 external-ui-url 哦！', 'alert');
      return false;
    }
  }, [activeProfile.isDemo, client, notify, speakMascot]);

  const upgradeCore = useCallback(
    async (options?: {
      channel?: CoreChannel;
      force?: boolean;
      customUrl?: string;
    }): Promise<boolean> => {
      speakMascot('正在向 Mihomo 核心发送升级指令，请稍候片刻哦~ ⚡', 'testing');
      if (activeProfile.isDemo) {
        await new Promise((r) => setTimeout(r, 950));
        notify(
          options?.customUrl
            ? '演示模式：已模拟发送自定义核心链接升级指令'
            : `演示模式：已模拟发送 POST /upgrade (${options?.channel || 'auto'}) 升级指令`,
          'success'
        );
        speakMascot('演示核心升级完成！接入真实 Mihomo 后端即可执行实际内核热更新~ ✨', 'excited');
        return true;
      }
      if (!client) return false;
      try {
        await client.upgradeCore(options);
        notify('Mihomo 核心升级指令已成功执行，核心将自动重启生效', 'success');
        speakMascot('太棒了！Mihomo 核心升级成功，正在重新点火启动中~ 🌟', 'excited');
        window.setTimeout(() => {
          refreshAll();
        }, 3500);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '未知错误';
        if (msg.toLowerCase().includes('already using latest')) {
          notify('当前核心已是对应渠道的最新版本（可开启“强制覆盖”重新安装）', 'info');
          speakMascot('内核回复说当前已经是最新版本啦！如果要重装可以勾选强制覆盖哦~', 'happy');
        } else {
          notify(`核心升级失败：${msg}`, 'error');
          speakMascot('核心升级遇到了一点小阻力，请检查网络或尝试使用自定义下载包替换哦！', 'alert');
        }
        return false;
      }
    },
    [activeProfile.isDemo, client, notify, refreshAll, speakMascot]
  );

  const restartCore = useCallback(async () => {
    if (activeProfile.isDemo) {
      notify('内核已重启 (演示)', 'success');
      speakMascot('星穹核心重启完成，能量满格 100%！⚡', 'excited');
      return;
    }
    if (!client) return;
    try {
      await client.restartCore();
      notify('Mihomo 核心正在重启...', 'warning');
      speakMascot('核心正在重新点火，请稍等几秒钟哦~', 'testing');
      window.setTimeout(() => {
        refreshAll();
      }, 2500);
    } catch (err) {
      notify(`重启失败: ${err instanceof Error ? err.message : '未知错误'}`, 'error');
    }
  }, [activeProfile.isDemo, client, notify, refreshAll, speakMascot]);

  // 后端配置增删改查
  const selectProfile = useCallback(
    (id: string) => {
      setActiveProfileId(id);
      const found = profiles.find((p) => p.id === id);
      if (found) {
        notify(`已切换后端：${found.name}`, 'info');
        speakMascot(
          found.isDemo
            ? '进入次元演示空间！这里的流量与节点均可自由把玩体验哦~ ✨'
            : `正在尝试连接真实 Mihomo 后端「${found.name}」...`,
          'happy'
        );
      }
    },
    [profiles, notify, speakMascot]
  );

  const addProfile = useCallback((profile: Omit<BackendProfile, 'id'>): BackendProfile => {
    const created: BackendProfile = {
      ...profile,
      id: `backend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isDemo: false,
    };
    setProfiles((prev) => [...prev, created]);
    return created;
  }, []);

  const updateProfile = useCallback((profile: BackendProfile) => {
    setProfiles((prev) => prev.map((p) => (p.id === profile.id ? profile : p)));
  }, []);

  const deleteProfile = useCallback(
    (id: string) => {
      setProfiles((prev) => {
        const filtered = prev.filter((p) => p.id !== id || p.isDemo);
        if (activeProfileId === id && filtered.length > 0) {
          setActiveProfileId(filtered[0].id);
        }
        return filtered;
      });
    },
    [activeProfileId]
  );

  const testBackendConnection = useCallback(async (profile: BackendProfile) => {
    if (profile.isDemo) {
      return { ok: true, version: DEMO_VERSION.version };
    }
    try {
      const testClient = new MihomoClient(profile);
      const ver = await testClient.getVersion();
      return { ok: true, version: ver.version };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '连接失败',
      };
    }
  }, []);

  const updateSettings = useCallback((patch: Partial<PanelSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    notify('已恢复默认二次元视觉配置', 'info');
  }, [notify]);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const value: MihomoContextValue = {
    profiles,
    activeProfile,
    connectionStatus,
    connectionError,
    version,
    selectProfile,
    addProfile,
    updateProfile,
    deleteProfile,
    testBackendConnection,
    traffic,
    trafficHistory,
    memory,
    connections,
    uploadTotal,
    downloadTotal,
    connectionsPaused,
    setConnectionsPaused,
    proxies,
    proxyProviders,
    rules,
    ruleProviders,
    testingNodes,
    testingGroups,
    groupTestStats,
    logs,
    logsPaused,
    setLogsPaused,
    clearLogs,
    config,
    refreshAll,
    switchProxy,
    testSingleProxyDelay,
    testGroupDelay,
    updateProxyProvider,
    healthCheckProxyProvider,
    updateAllProxyProviders,
    updateRuleProvider,
    updateAllRuleProviders,
    closeConnection,
    closeAllConnections,
    updateConfig,
    switchMode,
    reloadConfig,
    flushFakeIp,
    flushDns,
    upgradeGeo,
    upgradeUI,
    upgradeCore,
    restartCore,
    settings,
    updateSettings,
    resetSettings,
    mascot,
    isSpeaking,
    speakMascot,
    pokeMascot,
    touchMascot,
    testVoice,
    toasts,
    dismissToast,
    notify,
  };

  return <MihomoContext.Provider value={value}>{children}</MihomoContext.Provider>;
};

export function useMihomo(): MihomoContextValue {
  const ctx = useContext(MihomoContext);
  if (!ctx) throw new Error('useMihomo 必须在 MihomoProvider 内部使用');
  return ctx;
}
