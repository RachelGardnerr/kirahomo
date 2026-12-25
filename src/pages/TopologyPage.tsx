import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Activity,
  GitBranch,
  Globe2,
  Maximize2,
  Radio,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useMihomo } from '../context/MihomoContext';
import type { ProxyItem } from '../types/mihomo';
import {
  extractRegionTag,
  formatSpeed,
  getDelayLabel,
  getDelayTier,
  getGroupCurrentDelay,
  getProxyLatestDelay,
  isProxyGroupType,
  sortProxyGroupsByConfigOrder,
} from '../utils/format';

type TopologyFilter = 'all' | 'active';

interface TopoNode {
  id: string;
  label: string;
  subLabel: string;
  layer: 0 | 1 | 2;
  x: number;
  y: number;
  kind: 'core' | 'group' | 'exit';
  emoji: string;
  delay: number | null;
  activeConns: number;
  speed: number;
  proxyItem?: ProxyItem;
}

interface TopoEdge {
  id: string;
  from: string;
  to: string;
  active: boolean;
  speed: number;
  conns: number;
}

// 递归追踪策略组的最终出口节点名称（防循环）
function resolveFinalExit(
  proxies: Record<string, ProxyItem>,
  startName: string,
  depth = 0,
  visited = new Set<string>()
): string {
  if (depth > 8 || visited.has(startName)) return startName;
  visited.add(startName);
  const item = proxies[startName];
  if (!item || !isProxyGroupType(item.type) || !item.now) return startName;
  return resolveFinalExit(proxies, item.now, depth + 1, visited);
}

export const TopologyPage: React.FC = () => {
  const {
    proxies,
    connections,
    traffic,
    config,
    settings,
    testingNodes,
    testingGroups,
    switchProxy,
    testSingleProxyDelay,
    testGroupDelay,
    refreshAll,
    notify,
  } = useMihomo();

  const [filterMode, setFilterMode] = useState<TopologyFilter>('all');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [testingVisible, setTestingVisible] = useState(false);
  const [zoom, setZoom] = useState<number>(1);
  const [fitToView, setFitToView] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0, moved: false });
  const pinchStateRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 1,
  });
  const suppressClickRef = useRef(false);

  const clampZoom = (v: number) => Math.max(0.55, Math.min(1.8, Number(v.toFixed(2))));

  const handleZoomIn = () => {
    setFitToView(false);
    setZoom((z) => clampZoom(z + 0.15));
  };

  const handleZoomOut = () => {
    setFitToView(false);
    setZoom((z) => clampZoom(z - 0.15));
  };

  const handleResetZoom = () => {
    setFitToView(false);
    setZoom(1);
    scrollBoxRef.current?.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  };

  const handleToggleFit = () => {
    setFitToView((prev) => {
      const next = !prev;
      if (next) {
        setZoom(1);
        scrollBoxRef.current?.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
      }
      return next;
    });
  };

  const scrollToLayer = useCallback((ratio: number) => {
    const el = scrollBoxRef.current;
    if (!el) return;
    setFitToView(false);
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    el.scrollTo({ left: Math.round(maxScroll * ratio), behavior: 'smooth' });
  }, []);

  // 鼠标拖拽平移画布（区分点击与拖动，避免误触节点）
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollBoxRef.current) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: scrollBoxRef.current.scrollLeft,
      scrollTop: scrollBoxRef.current.scrollTop,
      moved: false,
    };
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active || !scrollBoxRef.current) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      st.moved = true;
    }
    if (st.moved) {
      scrollBoxRef.current.scrollLeft = st.scrollLeft - dx;
      scrollBoxRef.current.scrollTop = st.scrollTop - dy;
    }
  };

  const endMouseDrag = () => {
    if (dragStateRef.current.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
    dragStateRef.current.active = false;
    dragStateRef.current.moved = false;
    setIsDragging(false);
  };

  // 移动端双指捏合缩放 & 阻断冒泡防止触发外层左右切页手势
  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStateRef.current = {
        active: true,
        startDist: Math.hypot(dx, dy) || 1,
        startZoom: zoom,
      };
      setFitToView(false);
    }
  };

  const handleCanvasTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.touches.length === 2 && pinchStateRef.current.active) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scale = dist / pinchStateRef.current.startDist;
      setZoom(clampZoom(pinchStateRef.current.startZoom * scale));
    }
  };

  const handleCanvasTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.touches.length < 2) {
      pinchStateRef.current.active = false;
    }
  };

  // 统计每个策略组和出口节点的实时活跃连接与吞吐量
  const liveStats = useMemo(() => {
    const groupConns = new Map<string, { count: number; speed: number }>();
    const exitConns = new Map<string, { count: number; speed: number }>();

    connections.forEach((c) => {
      const spd = (c.downloadSpeed || 0) + (c.uploadSpeed || 0);
      const chain = c.chains || [];
      if (chain.length > 0) {
        const exitName = chain[0];
        const prevE = exitConns.get(exitName) || { count: 0, speed: 0 };
        exitConns.set(exitName, { count: prevE.count + 1, speed: prevE.speed + spd });

        // 链路中除出口外的策略组
        chain.slice(1).forEach((gName) => {
          const prevG = groupConns.get(gName) || { count: 0, speed: 0 };
          groupConns.set(gName, { count: prevG.count + 1, speed: prevG.speed + spd });
        });
      }
    });

    return { groupConns, exitConns };
  }, [connections]);

  // 构造三层二次元星轨拓扑图数据
  const graph = useMemo(() => {
    const allGroups = sortProxyGroupsByConfigOrder(
      proxies,
      Object.values(proxies).filter(
        (p) => isProxyGroupType(p.type) && p.name !== 'GLOBAL' && !p.hidden
      )
    );

    // 优先展示当前有活跃连接的策略组，同连接数保持启动配置顺序
    const sortedGroups = [...allGroups].sort((a, b) => {
      const ca = liveStats.groupConns.get(a.name)?.count || 0;
      const cb = liveStats.groupConns.get(b.name)?.count || 0;
      if (ca !== cb) return cb - ca;
      return 0;
    });

    const visibleGroups = (
      filterMode === 'active'
        ? sortedGroups.filter((g) => (liveStats.groupConns.get(g.name)?.count || 0) > 0)
        : sortedGroups
    ).slice(0, 7);

    const groupsToRender = visibleGroups.length > 0 ? visibleGroups : sortedGroups.slice(0, 6);

    const exitNameSet = new Set<string>();
    const groupToExitMap = new Map<string, string>();
    groupsToRender.forEach((g) => {
      const finalExit = resolveFinalExit(proxies, g.name);
      groupToExitMap.set(g.name, finalExit);
      exitNameSet.add(finalExit);
    });

    // 若存在 DIRECT 活跃直连，加入星图
    if ((liveStats.exitConns.get('DIRECT')?.count || 0) > 0) {
      exitNameSet.add('DIRECT');
    }

    const exitNames = Array.from(exitNameSet).slice(0, 8);
    const maxRows = Math.max(groupsToRender.length, exitNames.length, 3);
    const svgWidth = 960;
    const svgHeight = Math.max(430, maxRows * 74 + 70);

    const nodes: TopoNode[] = [];
    const edges: TopoEdge[] = [];

    // 第 0 层：本地星穹核心
    const coreId = 'core::mihomo';
    nodes.push({
      id: coreId,
      label: 'Mihomo 星穹核心',
      subLabel: `${(config?.mode || 'rule').toUpperCase()} · ${connections.length} 活跃`,
      layer: 0,
      x: 132,
      y: svgHeight / 2,
      kind: 'core',
      emoji: '🌌',
      delay: null,
      activeConns: connections.length,
      speed: traffic.down + traffic.up,
    });

    // 第 1 层：策略组节点
    const groupSpacing = (svgHeight - 90) / Math.max(1, groupsToRender.length);
    groupsToRender.forEach((g, idx) => {
      const gStat = liveStats.groupConns.get(g.name) || { count: 0, speed: 0 };
      const y = 45 + groupSpacing * (idx + 0.5);
      const id = `group::${g.name}`;
      nodes.push({
        id,
        label: g.name,
        subLabel: `${g.type} · ${g.all?.length || 0} 项`,
        layer: 1,
        x: 470,
        y,
        kind: 'group',
        emoji: g.type === 'URLTest' ? '⚡' : g.type === 'Fallback' ? '🛟' : '✨',
        delay: getGroupCurrentDelay(proxies, g, settings.latencyTestUrl),
        activeConns: gStat.count,
        speed: gStat.speed,
        proxyItem: g,
      });

      edges.push({
        id: `${coreId}->${id}`,
        from: coreId,
        to: id,
        active: gStat.count > 0,
        speed: gStat.speed,
        conns: gStat.count,
      });
    });

    // 第 2 层：最终出口星辰节点
    const exitSpacing = (svgHeight - 90) / Math.max(1, exitNames.length);
    exitNames.forEach((exitName, idx) => {
      const eStat = liveStats.exitConns.get(exitName) || { count: 0, speed: 0 };
      const item = proxies[exitName];
      const y = 45 + exitSpacing * (idx + 0.5);
      const id = `exit::${exitName}`;
      const region = extractRegionTag(exitName);
      nodes.push({
        id,
        label: exitName,
        subLabel: item?.type || 'Outbound',
        layer: 2,
        x: 815,
        y,
        kind: 'exit',
        emoji: region.emoji,
        delay: getProxyLatestDelay(item, settings.latencyTestUrl),
        activeConns: eStat.count,
        speed: eStat.speed,
        proxyItem: item,
      });
    });

    // 策略组 -> 出口连线
    groupsToRender.forEach((g) => {
      const exitName = groupToExitMap.get(g.name);
      if (!exitName || !exitNames.includes(exitName)) return;
      const gStat = liveStats.groupConns.get(g.name) || { count: 0, speed: 0 };
      const eStat = liveStats.exitConns.get(exitName) || { count: 0, speed: 0 };
      const isAct = gStat.count > 0 && eStat.count > 0;
      edges.push({
        id: `group::${g.name}->exit::${exitName}`,
        from: `group::${g.name}`,
        to: `exit::${exitName}`,
        active: isAct,
        speed: Math.min(gStat.speed, eStat.speed),
        conns: Math.min(gStat.count, eStat.count),
      });
    });

    // 若有直接命中 DIRECT 的连接，从核心直连到 DIRECT
    const directStat = liveStats.exitConns.get('DIRECT');
    if (directStat && directStat.count > 0 && exitNames.includes('DIRECT')) {
      edges.push({
        id: `${coreId}->exit::DIRECT`,
        from: coreId,
        to: 'exit::DIRECT',
        active: true,
        speed: directStat.speed,
        conns: directStat.count,
      });
    }

    return { nodes, edges, svgWidth, svgHeight, exitNames };
  }, [
    proxies,
    liveStats,
    filterMode,
    config?.mode,
    connections.length,
    traffic.down,
    traffic.up,
    settings.latencyTestUrl,
  ]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, TopoNode>();
    graph.nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [graph.nodes]);

  const activeFocusId = hoveredId || selectedId;

  const highlightedSet = useMemo(() => {
    if (!activeFocusId) return null;
    const set = new Set<string>([activeFocusId]);
    graph.edges.forEach((e) => {
      if (e.from === activeFocusId || e.to === activeFocusId) {
        set.add(e.from);
        set.add(e.to);
        set.add(e.id);
      }
    });
    return set;
  }, [activeFocusId, graph.edges]);

  const selectedNode = useMemo(() => {
    if (selectedId && nodeMap.has(selectedId)) return nodeMap.get(selectedId)!;
    return graph.nodes.find((n) => n.kind === 'group') || graph.nodes[0] || null;
  }, [selectedId, nodeMap, graph.nodes]);

  const handleTestAllVisibleExits = async () => {
    if (graph.exitNames.length === 0) return;
    setTestingVisible(true);
    try {
      const results = await Promise.all(
        graph.exitNames.map((n) => testSingleProxyDelay(n, { silent: true }))
      );
      const okCount = results.filter((d) => typeof d === 'number' && d > 0).length;
      const failCount = results.length - okCount;
      notify(
        `拓扑出口测速完成：成功 ${okCount} 个，失败 ${failCount} 个`,
        failCount === 0 ? 'success' : okCount > 0 ? 'warning' : 'error'
      );
    } finally {
      setTestingVisible(false);
    }
  };

  const getDelayStroke = (delay: number | null) => {
    const tier = getDelayTier(delay);
    if (tier === 'excellent') return 'var(--accent-green)';
    if (tier === 'good') return 'var(--accent-cyan)';
    if (tier === 'fair') return 'var(--accent-amber)';
    if (tier === 'slow' || tier === 'timeout') return 'var(--accent-red)';
    return 'var(--accent-purple)';
  };

  return (
    <div className="page-stack topology-page" data-no-swipe="true">
      {/* 顶部控制栏 */}
      <section className="toolbar-card glass-card">
        <div className="subtab-pills">
          <button
            type="button"
            className={`subtab-btn ${filterMode === 'all' ? 'active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            <GitBranch size={15} />
            <span>全策略星轨图</span>
          </button>
          <button
            type="button"
            className={`subtab-btn ${filterMode === 'active' ? 'active' : ''}`}
            onClick={() => setFilterMode('active')}
          >
            <Radio size={15} />
            <span>实时活跃光路</span>
            <span className="mini-tag mono">{connections.length}</span>
          </button>
        </div>

        <div className="toolbar-controls">
          <button
            type="button"
            className="btn-primary small"
            onClick={handleTestAllVisibleExits}
            disabled={testingVisible || graph.exitNames.length === 0}
          >
            <Zap size={14} className={testingVisible ? 'spin-icon' : ''} />
            <span>{testingVisible ? '脉冲测速中...' : '测速全部出口'}</span>
          </button>
          <button type="button" className="icon-btn" onClick={refreshAll} title="刷新拓扑数据">
            <RefreshCw size={15} />
          </button>
        </div>
      </section>

      {/* 主星图舞台 + 右侧检视操作卡 */}
      <section className="topology-layout">
        <div className="panel-card glass-card topology-canvas-card" data-no-swipe="true">
          <div className="panel-card-header">
            <div className="panel-title-wrap">
              <Sparkles size={18} className="accent-pink-icon" />
              <div>
                <h2>二次元星轨流量拓扑</h2>
                <p>左右自由拖拽浏览（已锁定防误切页）· 支持双指缩放与点击操控</p>
              </div>
            </div>
            <div className="topo-legend">
              <span>
                <i className="legend-orb active" /> 活跃流量光束
              </span>
              <span>
                <i className="legend-orb idle" /> 备用星轨
              </span>
            </div>
          </div>

          {/* 拓扑交互控制条：快速定位三层 + 缩放 / 全景适配 */}
          <div className="topo-interact-bar">
            <div className="topo-layer-jumps">
              <button type="button" className="chip-btn mini" onClick={() => scrollToLayer(0)}>
                01 核心
              </button>
              <button type="button" className="chip-btn mini" onClick={() => scrollToLayer(0.5)}>
                02 策略
              </button>
              <button type="button" className="chip-btn mini" onClick={() => scrollToLayer(1)}>
                03 出口
              </button>
            </div>
            <div className="topo-zoom-controls">
              <button
                type="button"
                className="icon-btn tiny"
                onClick={handleZoomOut}
                title="缩小拓扑图"
                aria-label="缩小"
              >
                <ZoomOut size={13} />
              </button>
              <span className="topo-zoom-label mono">
                {fitToView ? '适配' : `${Math.round(zoom * 100)}%`}
              </span>
              <button
                type="button"
                className="icon-btn tiny"
                onClick={handleZoomIn}
                title="放大拓扑图"
                aria-label="放大"
              >
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                className={`chip-btn mini ${fitToView ? 'active' : ''}`}
                onClick={handleToggleFit}
                title="一屏完整展示全部三层拓扑"
              >
                <Maximize2 size={11} /> 全景
              </button>
              <button
                type="button"
                className="icon-btn tiny"
                onClick={handleResetZoom}
                title="重置视图 (100%)"
                aria-label="重置视图"
              >
                <RotateCcw size={12} />
              </button>
            </div>
          </div>

          <div
            ref={scrollBoxRef}
            className={`topology-svg-scroll ${isDragging ? 'is-dragging' : ''} ${
              fitToView ? 'is-fit' : ''
            }`}
            data-no-swipe="true"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={endMouseDrag}
            onMouseLeave={endMouseDrag}
            onTouchStart={handleCanvasTouchStart}
            onTouchMove={handleCanvasTouchMove}
            onTouchEnd={handleCanvasTouchEnd}
            onTouchCancel={handleCanvasTouchEnd}
          >
            <svg
              viewBox={`0 0 ${graph.svgWidth} ${graph.svgHeight}`}
              className="topology-svg"
              style={
                fitToView
                  ? { width: '100%', minWidth: '100%' }
                  : { width: `${Math.round(740 * zoom)}px`, minWidth: `${Math.round(740 * zoom)}px` }
              }
              role="img"
              aria-label="Mihomo 代理节点星轨拓扑图"
            >
              <defs>
                <linearGradient id="topoBeamActive" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--accent-pink)" />
                  <stop offset="50%" stopColor="var(--accent-purple)" />
                  <stop offset="100%" stopColor="var(--accent-cyan)" />
                </linearGradient>
                <filter id="topoGlow" x="-15%" y="-25%" width="130%" height="150%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* 列标题指引 */}
              <g className="topo-col-headers">
                <text x="132" y="24" textAnchor="middle">
                  01 · 本地终端结界
                </text>
                <text x="470" y="24" textAnchor="middle">
                  02 · 分流策略星云
                </text>
                <text x="815" y="24" textAnchor="middle">
                  03 · 远端出口星辰
                </text>
              </g>

              {/* 连线光束 + 动态流光星点 */}
              {graph.edges.map((edge, idx) => {
                const src = nodeMap.get(edge.from);
                const dst = nodeMap.get(edge.to);
                if (!src || !dst) return null;

                const sx = src.x + 96;
                const sy = src.y;
                const dx = dst.x - 102;
                const dy = dst.y;
                const c1x = sx + (dx - sx) * 0.48;
                const c2x = sx + (dx - sx) * 0.52;
                const pathD = `M ${sx} ${sy} C ${c1x} ${sy}, ${c2x} ${dy}, ${dx} ${dy}`;
                const pathId = `topo-path-${idx}`;

                const isDimmed = Boolean(highlightedSet && !highlightedSet.has(edge.id));
                const speedDur = edge.speed > 1_200_000 ? '1.35s' : edge.speed > 200_000 ? '2.1s' : '3.2s';

                return (
                  <g key={edge.id} opacity={isDimmed ? 0.16 : 1} className="topo-edge-group">
                    <path
                      id={pathId}
                      d={pathD}
                      fill="none"
                      stroke={edge.active ? 'url(#topoBeamActive)' : 'var(--border-glass)'}
                      strokeWidth={edge.active ? 2.8 : 1.5}
                      strokeDasharray={edge.active ? undefined : '5 6'}
                      filter={edge.active ? 'url(#topoGlow)' : undefined}
                    />
                    {edge.active && (
                      <>
                        <circle r="3.6" fill="#ffffff" filter="url(#topoGlow)">
                          <animateMotion dur={speedDur} repeatCount="indefinite">
                            <mpath href={`#${pathId}`} />
                          </animateMotion>
                        </circle>
                        <circle r="2.2" fill="var(--accent-cyan)">
                          <animateMotion
                            dur={speedDur}
                            begin={`${(idx % 3) * 0.45}s`}
                            repeatCount="indefinite"
                          >
                            <mpath href={`#${pathId}`} />
                          </animateMotion>
                        </circle>
                      </>
                    )}
                  </g>
                );
              })}

              {/* 节点卡片 */}
              {graph.nodes.map((node) => {
                const isSelected = selectedNode?.id === node.id;
                const isDimmed = Boolean(highlightedSet && !highlightedSet.has(node.id));
                const boxW = node.kind === 'core' ? 192 : 204;
                const boxH = 54;
                const rx = node.x - boxW / 2;
                const ry = node.y - boxH / 2;
                const accentStroke =
                  node.kind === 'exit'
                    ? getDelayStroke(node.delay)
                    : node.kind === 'core'
                    ? 'var(--accent-pink)'
                    : 'var(--accent-purple)';

                const shortTitle =
                  node.label.length > 15 ? `${node.label.slice(0, 14)}…` : node.label;

                return (
                  <g
                    key={node.id}
                    className={`topo-node ${isSelected ? 'selected' : ''}`}
                    opacity={isDimmed ? 0.25 : 1}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      setSelectedId(node.id);
                    }}
                  >
                    <rect
                      x={rx}
                      y={ry}
                      width={boxW}
                      height={boxH}
                      rx="14"
                      fill="var(--bg-glass-strong)"
                      stroke={isSelected ? 'var(--accent-pink)' : accentStroke}
                      strokeWidth={isSelected ? 2.4 : node.activeConns > 0 ? 1.8 : 1.1}
                    />
                    {/* 左侧状态发光竖条 */}
                    <rect
                      x={rx + 5}
                      y={ry + 11}
                      width="4"
                      height={boxH - 22}
                      rx="2"
                      fill={accentStroke}
                    />
                    <text x={rx + 18} y={ry + 24} className="topo-node-title">
                      {node.emoji} {shortTitle}
                    </text>
                    <text x={rx + 18} y={ry + 42} className="topo-node-sub mono">
                      {node.kind === 'exit'
                        ? `${node.subLabel} · ${getDelayLabel(node.delay)}`
                        : node.activeConns > 0
                        ? `${node.activeConns} 连接 · ${formatSpeed(node.speed)}`
                        : node.subLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* 右侧节点检视与快捷操控卡 */}
        <aside className="panel-card glass-card topology-inspector">
          <div className="panel-card-header">
            <div className="panel-title-wrap">
              {selectedNode?.kind === 'core' ? (
                <Activity size={18} className="accent-pink-icon" />
              ) : selectedNode?.kind === 'group' ? (
                <Shield size={18} className="accent-purple-icon" />
              ) : (
                <Globe2 size={18} className="accent-cyan-icon" />
              )}
              <div>
                <h2>节点检视控制台</h2>
                <p>在星图中直接测速或切换路由</p>
              </div>
            </div>
          </div>

          {!selectedNode ? (
            <div className="empty-inline">点击左侧星图中的任意节点查看详情</div>
          ) : (
            <div className="inspector-body">
              <div className="inspector-head-card">
                <div className="inspector-node-title">
                  <span>{selectedNode.emoji}</span>
                  <strong>{selectedNode.label}</strong>
                </div>
                <div className="inspector-meta-pills">
                  <span className="mini-tag mono">{selectedNode.subLabel}</span>
                  {selectedNode.kind !== 'core' && (
                    <span className={`delay-badge ${getDelayTier(selectedNode.delay)} mono`}>
                      {getDelayLabel(selectedNode.delay)}
                    </span>
                  )}
                  <span className="pill-badge cyan mono">{selectedNode.activeConns} 活跃连接</span>
                </div>
                {selectedNode.speed > 0 && (
                  <div className="inspector-speed mono">
                    实时吞吐：{formatSpeed(selectedNode.speed)}
                  </div>
                )}
              </div>

              {/* 若选中策略组，直接允许切节点 & 测速 */}
              {selectedNode.kind === 'group' && selectedNode.proxyItem && (
                <div className="inspector-section">
                  <div className="inspector-section-head">
                    <span>组内可选节点 ({selectedNode.proxyItem.all?.length || 0})</span>
                    <button
                      type="button"
                      className="chip-btn mini"
                      onClick={() => testGroupDelay(selectedNode.label)}
                      disabled={Boolean(testingGroups[selectedNode.label])}
                    >
                      <Zap size={12} /> 测速本组
                    </button>
                  </div>

                  <div className="inspector-node-list">
                    {(selectedNode.proxyItem.all || []).slice(0, 14).map((member) => {
                      const isNow = selectedNode.proxyItem?.now === member;
                      const mItem = proxies[member];
                      const grpTestUrl = selectedNode.proxyItem?.testUrl;
                      const grpExpected = selectedNode.proxyItem?.expectedStatus;
                      const mDelay =
                        mItem && isProxyGroupType(mItem.type)
                          ? getGroupCurrentDelay(proxies, mItem, grpTestUrl || settings.latencyTestUrl)
                          : getProxyLatestDelay(mItem, [grpTestUrl, settings.latencyTestUrl]);
                      const canSelect = selectedNode.proxyItem?.type === 'Selector';
                      const isTesting = Boolean(testingNodes[member]);
                      const memberTestOpts = {
                        testUrl: grpTestUrl,
                        expectedStatus: grpExpected,
                      };
                      return (
                        <div
                          key={member}
                          role="button"
                          tabIndex={0}
                          className={`inspector-member-btn ${isNow ? 'active' : ''}`}
                          onClick={() => {
                            if (canSelect) {
                              switchProxy(selectedNode.label, member);
                            } else {
                              testSingleProxyDelay(member, memberTestOpts);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (canSelect) {
                                switchProxy(selectedNode.label, member);
                              } else {
                                testSingleProxyDelay(member, memberTestOpts);
                              }
                            }
                          }}
                        >
                          <span className="truncate">
                            {extractRegionTag(member).emoji} {member}
                          </span>
                          <button
                            type="button"
                            className={`delay-badge interactive ${getDelayTier(mDelay)} ${
                              isTesting ? 'testing' : ''
                            } mono`}
                            onClick={(e) => {
                              e.stopPropagation();
                              testSingleProxyDelay(member, memberTestOpts);
                            }}
                            disabled={isTesting}
                            title="点击单独测速"
                          >
                            {isTesting ? '···' : getDelayLabel(mDelay)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 若选中出口节点，支持单点测速与查看流经域名 */}
              {selectedNode.kind === 'exit' && (
                <div className="inspector-section">
                  <button
                    type="button"
                    className="btn-primary small"
                    style={{ width: '100%' }}
                    onClick={() => testSingleProxyDelay(selectedNode.label)}
                    disabled={Boolean(testingNodes[selectedNode.label])}
                  >
                    <Zap size={14} />
                    <span>
                      {testingNodes[selectedNode.label] ? '发射测速脉冲中...' : '发射星光延迟测速'}
                    </span>
                  </button>

                  <div className="inspector-section-head" style={{ marginTop: 12 }}>
                    <span>经过此出口的活跃会话</span>
                  </div>
                  <div className="inspector-conns">
                    {connections
                      .filter((c) => c.chains[0] === selectedNode.label)
                      .slice(0, 6)
                      .map((c) => (
                        <div key={c.id} className="inspector-conn-row mono">
                          <span className="truncate">{c.metadata.host || c.metadata.destinationIP}</span>
                          <span className="down-text">{formatSpeed(c.downloadSpeed || 0)}</span>
                        </div>
                      ))}
                    {connections.filter((c) => c.chains[0] === selectedNode.label).length === 0 && (
                      <div className="empty-inline">当前暂无经由该节点的活跃连接</div>
                    )}
                  </div>
                </div>
              )}

              {/* 若选中核心节点 */}
              {selectedNode.kind === 'core' && (
                <div className="inspector-section">
                  <div className="inspector-core-grid mono">
                    <div>
                      <span>下行速率</span>
                      <strong className="down-text">{formatSpeed(traffic.down)}</strong>
                    </div>
                    <div>
                      <span>上行速率</span>
                      <strong className="up-text">{formatSpeed(traffic.up)}</strong>
                    </div>
                    <div>
                      <span>当前模式</span>
                      <strong>{(config?.mode || 'rule').toUpperCase()}</strong>
                    </div>
                    <div>
                      <span>策略节点数</span>
                      <strong>{Object.keys(proxies).length}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </section>
    </div>
  );
};
