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
import { MihomoClient } from '../services/mihomoClient';
import { voiceEngine } from '../services/voiceEngine';
import type {
  BackendProfile,
  ConnectionItem,
  ConnectionsSnapshot,
  CoreChannel,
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
import { formatClockTime, getLatestDelay, isRealSubscriptionProvider } from '../utils/format';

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

  // 日志与配置
  logs: LogEntry[];
  logsPaused: boolean;
  setLogsPaused: React.Dispatch<React.SetStateAction<boolean>>;
  clearLogs: () => void;
  config: MihomoConfig | null;

  // 核心操作
  refreshAll: () => Promise<void>;
  switchProxy: (groupName: string, proxyName: string) => Promise<void>;
  testSingleProxyDelay: (proxyName: string) => Promise<number | null>;
  testGroupDelay: (groupName: string) => Promise<void>;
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

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logsPaused, setLogsPaused] = useState(false);
  const [config, setConfig] = useState<MihomoConfig | null>(null);

  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [mascot, setMascot] = useState<MascotState>({
    mood: 'happy',
    message: '欢迎回到星穹观测站！所有星轨代理链路已准备就绪~ ✨',
    pulseCount: 0,
  });

  const demoSimRef = useRef<DemoSimulator>(new DemoSimulator());
  const prevConnTrafficRef = useRef<Map<string, { up: number; down: number; time: number }>>(new Map());
  const connectionsPausedRef = useRef(connectionsPaused);
  const logsPausedRef = useRef(logsPaused);
  const settingsRef = useRef(settings);
  const pokeIndexRef = useRef(0);

  connectionsPausedRef.current = connectionsPaused;
  logsPausedRef.current = logsPaused;
  settingsRef.current = settings;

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
    }, 3600);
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
      if (zone === 'head') {
        const lines = [
          '诶嘿嘿~ 指挥官摸头好舒服呀，呆毛都要翘起来啦！💗',
          '被温柔摸头了！星轨能量瞬间回复 100% 呢~ ✨',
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
    const msg = '指挥官你好！我是星穹导航员 Kira，语音播报系统运行正常哦~ ✨';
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
      setProxies((prev) => (Object.keys(prev).length > 0 ? prev : createInitialDemoProxies().proxies));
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
      const [ver, px, cfg, rl] = await Promise.all([
        client.getVersion(),
        client.getProxies(),
        client.getConfigs(),
        client.getRules(),
      ]);
      setVersion(ver);
      setProxies(px.proxies || {});
      setConfig(cfg);
      setRules(rl.rules || []);
      setConnectionStatus('connected');

      // Providers 独立容错拉取（部分旧内核可能未开启）
      const [pProv, rProv] = await Promise.allSettled([
        client.getProxyProviders(),
        client.getRuleProviders(),
      ]);
      setProxyProviders(pProv.status === 'fulfilled' ? pProv.value.providers || {} : {});
      setRuleProviders(rProv.status === 'fulfilled' ? rProv.value.providers || {} : {});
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
    prevConnTrafficRef.current.clear();

    if (activeProfile.isDemo) {
      demoSimRef.current = new DemoSimulator();
      setVersion(DEMO_VERSION);
      setProxies(createInitialDemoProxies().proxies);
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
          const delay = getLatestDelay(targetNode?.history) ?? 35;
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
    async (proxyName: string): Promise<number | null> => {
      setTestingNodes((prev) => ({ ...prev, [proxyName]: true }));
      try {
        if (activeProfile.isDemo) {
          await new Promise((r) => setTimeout(r, 260 + Math.random() * 420));
          const simulated =
            proxyName === 'REJECT'
              ? 0
              : proxyName === 'DIRECT'
              ? 10 + Math.floor(Math.random() * 14)
              : proxyName.includes('香港')
              ? 22 + Math.floor(Math.random() * 26)
              : proxyName.includes('日本') || proxyName.includes('东京') || proxyName.includes('大阪')
              ? 42 + Math.floor(Math.random() * 34)
              : proxyName.includes('台北') || proxyName.includes('新加坡') || proxyName.includes('首尔')
              ? 55 + Math.floor(Math.random() * 48)
              : 135 + Math.floor(Math.random() * 120);

          setProxies((prev) => {
            const item = prev[proxyName];
            if (!item) return prev;
            return {
              ...prev,
              [proxyName]: {
                ...item,
                alive: simulated > 0,
                history: [...(item.history || []).slice(-4), { time: new Date().toISOString(), delay: simulated }],
              },
            };
          });
          if (simulated > 0 && simulated < 60) {
            speakMascot(`哇！「${proxyName}」只要 ${simulated}ms，飞一般的光速呢！⚡`, 'excited');
          }
          return simulated;
        }

        if (!client) return null;
        const res = await client.testProxyDelay(
          proxyName,
          settings.latencyTestUrl,
          settings.latencyTimeout
        );
        const delay = res.delay ?? 0;
        setProxies((prev) => {
          const item = prev[proxyName];
          if (!item) return prev;
          return {
            ...prev,
            [proxyName]: {
              ...item,
              alive: delay > 0,
              history: [...(item.history || []).slice(-4), { time: new Date().toISOString(), delay }],
            },
          };
        });
        return delay;
      } catch {
        setProxies((prev) => {
          const item = prev[proxyName];
          if (!item) return prev;
          return {
            ...prev,
            [proxyName]: {
              ...item,
              alive: false,
              history: [...(item.history || []).slice(-4), { time: new Date().toISOString(), delay: 0 }],
            },
          };
        });
        return 0;
      } finally {
        setTestingNodes((prev) => ({ ...prev, [proxyName]: false }));
      }
    },
    [activeProfile.isDemo, client, settings.latencyTestUrl, settings.latencyTimeout, speakMascot]
  );

  const testGroupDelay = useCallback(
    async (groupName: string) => {
      const group = proxies[groupName];
      if (!group || !group.all) return;

      setTestingGroups((prev) => ({ ...prev, [groupName]: true }));
      speakMascot(`正在向「${groupName}」全部节点发射星光测速脉冲~ ⚡`, 'testing');

      try {
        if (activeProfile.isDemo) {
          await Promise.all(group.all.map((name) => testSingleProxyDelay(name)));
          notify(`「${groupName}」全组测速完成`, 'success');
          speakMascot(`「${groupName}」测速大功告成！挑选一颗最亮的星轨吧~ 🌟`, 'happy');
          return;
        }

        if (!client) return;
        try {
          const resultMap = await client.testGroupDelay(
            groupName,
            settings.latencyTestUrl,
            settings.latencyTimeout
          );
          const ts = new Date().toISOString();
          setProxies((prev) => {
            const next = { ...prev };
            for (const [nodeName, delay] of Object.entries(resultMap)) {
              if (next[nodeName]) {
                next[nodeName] = {
                  ...next[nodeName],
                  alive: delay > 0,
                  history: [...(next[nodeName].history || []).slice(-4), { time: ts, delay }],
                };
              }
            }
            return next;
          });
        } catch {
          // 降级为逐节点并发测速
          await Promise.all(group.all.map((name) => testSingleProxyDelay(name)));
        }
        notify(`「${groupName}」测速完成`, 'success');
        speakMascot(`「${groupName}」全部节点延迟已刷新完成！✨`, 'happy');
      } finally {
        setTestingGroups((prev) => ({ ...prev, [groupName]: false }));
      }
    },
    [
      proxies,
      activeProfile.isDemo,
      client,
      settings.latencyTestUrl,
      settings.latencyTimeout,
      testSingleProxyDelay,
      notify,
      speakMascot,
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
      speakMascot(`结界切换为【${labels[mode]}】！一切听从指挥官安排~ ✨`, 'happy');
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
