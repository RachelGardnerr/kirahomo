import React, { useEffect, useState } from 'react';

export interface Live2DPresetModel {
  id: string;
  name: string;
  desc: string;
  url: string;
  scale: number;
  position: [number, number];
}

// 精选开源 Cubism 3/4 Live2D 预设模型（通过 jsDelivr 全球 CDN 分发）
export const LIVE2D_PRESET_MODELS: Live2DPresetModel[] = [
  {
    id: 'senko',
    name: '🦊 仙狐小姐 (Senko)',
    desc: '温柔治愈系和风狐娘 · Cubism 3 完整骨骼动画',
    url: 'https://fastly.jsdelivr.net/gh/Eikanya/Live2d-model/Live2D/Senko_Normals/senko.model3.json',
    scale: 0.11,
    position: [-20, 40],
  },
  {
    id: 'mori-miko',
    name: '🌸 森之巫女 (Mori Miko)',
    desc: '灵动白发狐耳巫女 · 飘逸柔顺发丝物理',
    url: 'https://fastly.jsdelivr.net/gh/Eikanya/Live2d-model/galgame%20live2d/Fox%20Hime%20Zero/mori_miko/mori_miko.model3.json',
    scale: 0.095,
    position: [10, 65],
  },
  {
    id: 'haru',
    name: '✨ 星光学姐 (Haru)',
    desc: 'Live2D 官方经典二次元少女 · 高流畅度表情',
    url: 'https://fastly.jsdelivr.net/gh/guansss/pixi-live2d-display/test/assets/haru/haru_greeter_t03.model3.json',
    scale: 0.09,
    position: [0, 50],
  },
];

interface Oml2dInstance {
  stageSlideOut?: () => Promise<void> | void;
  clearTips?: () => void;
  tipsMessage?: (msg: string, duration?: number, priority?: number) => void;
}

declare global {
  interface Window {
    OML2D?: {
      loadOml2d: (options: Record<string, unknown>) => Oml2dInstance;
    };
    __kirahomoOml2dLoaded?: boolean;
  }
}

const OML2D_CDNS = [
  'https://fastly.jsdelivr.net/npm/oh-my-live2d@latest',
  'https://unpkg.com/oh-my-live2d@latest',
];

function loadOml2dScript(): Promise<void> {
  if (window.OML2D?.loadOml2d) return Promise.resolve();

  return new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= OML2D_CDNS.length) {
        reject(new Error('无法连接 Live2D CDN（离线环境建议使用内置 2.5D 多表情立绘）'));
        return;
      }
      const url = OML2D_CDNS[idx++];
      const existing = document.querySelector(`script[src="${url}"]`);
      if (existing && window.OML2D?.loadOml2d) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => {
        if (window.OML2D?.loadOml2d) {
          resolve();
        } else {
          tryNext();
        }
      };
      script.onerror = () => {
        script.remove();
        tryNext();
      };
      document.head.appendChild(script);
    };
    tryNext();
  });
}

function cleanupOml2dDom(): void {
  const selectors = ['#oml2d-stage', '#oml2d-statusBar', '#oml2d-tips', '#oml2d-menus'];
  selectors.forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => el.remove());
  });
}

interface RealLive2DLoaderProps {
  modelUrl: string;
  onFallback: (reason: string) => void;
}

// 真正的 Cubism WebGL Live2D 骨骼模型加载器（按需加载，离线失败时优雅回退）
export const RealLive2DLoader: React.FC<RealLive2DLoaderProps> = ({ modelUrl, onFallback }) => {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    cleanupOml2dDom();

    const preset = LIVE2D_PRESET_MODELS.find((m) => m.url === modelUrl);
    const activeUrl = modelUrl.trim() || LIVE2D_PRESET_MODELS[0].url;

    loadOml2dScript()
      .then(() => {
        if (cancelled || !window.OML2D?.loadOml2d) return;
        cleanupOml2dDom();
        window.OML2D.loadOml2d({
          dockedPosition: 'right',
          mobileDisplay: true,
          primaryColor: '#ff7eb6',
          sayHello: false,
          menus: { disable: true },
          tips: { style: { display: 'none' } },
          statusBar: { disable: true },
          stageStyle: {
            width: 240,
            height: 290,
            right: '12px',
            bottom: '46px',
            zIndex: 42,
          },
          models: [
            {
              path: activeUrl,
              scale: preset?.scale ?? 0.1,
              position: preset?.position ?? [-10, 45],
              stageStyle: {
                width: 240,
                height: 290,
              },
            },
          ],
        });
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus('error');
        onFallback(err instanceof Error ? err.message : 'Live2D 模型加载失败');
      });

    return () => {
      cancelled = true;
      cleanupOml2dDom();
    };
  }, [modelUrl, onFallback]);

  if (status === 'loading') {
    return (
      <div className="live2d-loading-pill glass-card">
        <span className="live-dot" />
        <span>正在唤醒真 Live2D 骨骼模型...</span>
      </div>
    );
  }

  return null;
};
