import React, { useMemo, useState } from 'react';
import type { TrafficPoint } from '../types/mihomo';
import { formatSpeed } from '../utils/format';

interface TrafficChartProps {
  data: TrafficPoint[];
  height?: number;
}

// 平滑三次贝塞尔路径构造器
function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cpX = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cpX} ${p0.y.toFixed(1)}, ${cpX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export const TrafficChart: React.FC<TrafficChartProps> = ({ data, height = 210 }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const viewWidth = 680;
  const viewHeight = height;
  const padTop = 18;
  const padBottom = 26;
  const padLeft = 10;
  const padRight = 10;
  const plotW = viewWidth - padLeft - padRight;
  const plotH = viewHeight - padTop - padBottom;

  const { downPoints, upPoints, maxVal, gridLabels } = useMemo(() => {
    const safeData =
      data.length >= 2
        ? data
        : [
            { up: 0, down: 0, time: '--:--:--', timestamp: 0 },
            { up: 0, down: 0, time: '--:--:--', timestamp: 1 },
          ];

    const peak = safeData.reduce((m, p) => Math.max(m, p.down, p.up), 1024 * 64);
    const niceMax = peak * 1.18;

    const toCoords = (selector: (p: TrafficPoint) => number) =>
      safeData.map((p, idx) => {
        const x = padLeft + (idx / Math.max(1, safeData.length - 1)) * plotW;
        const ratio = Math.min(1, selector(p) / niceMax);
        const y = padTop + plotH - ratio * plotH;
        return { x, y };
      });

    return {
      downPoints: toCoords((p) => p.down),
      upPoints: toCoords((p) => p.up),
      maxVal: niceMax,
      gridLabels: [niceMax, niceMax * 0.5, 0],
    };
  }, [data, plotH, plotW]);

  const downLine = buildSmoothPath(downPoints);
  const upLine = buildSmoothPath(upPoints);

  const downArea =
    downPoints.length > 0
      ? `${downLine} L ${downPoints[downPoints.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(
          1
        )} L ${downPoints[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const upArea =
    upPoints.length > 0
      ? `${upLine} L ${upPoints[upPoints.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(
          1
        )} L ${upPoints[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const activePoint = hoverIdx !== null && data[hoverIdx] ? data[hoverIdx] : null;
  const activeDownCoord = hoverIdx !== null && downPoints[hoverIdx] ? downPoints[hoverIdx] : null;
  const activeUpCoord = hoverIdx !== null && upPoints[hoverIdx] ? upPoints[hoverIdx] : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (data.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * viewWidth;
    const ratio = Math.max(0, Math.min(1, (relX - padLeft) / plotW));
    const idx = Math.round(ratio * (data.length - 1));
    setHoverIdx(idx);
  };

  return (
    <div className="traffic-chart-wrap">
      <div className="traffic-chart-legend">
        <div className="legend-group">
          <span className="legend-item">
            <span className="legend-dot down" />
            下行速率
          </span>
          <span className="legend-item">
            <span className="legend-dot up" />
            上行速率
          </span>
        </div>
        <span className="legend-peak">峰值标尺：{formatSpeed(maxVal)}</span>
      </div>

      <div className="traffic-svg-container">
        <svg
          viewBox={`0 0 ${viewWidth} ${viewHeight}`}
          className="traffic-svg"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="downFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="upFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-pink)" stopOpacity="0.38" />
              <stop offset="100%" stopColor="var(--accent-pink)" stopOpacity="0.01" />
            </linearGradient>
            <filter id="neonGlow" x="-10%" y="-20%" width="120%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 水平参考网格 */}
          {[0, 0.5, 1].map((t, i) => {
            const y = padTop + plotH * t;
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  x2={viewWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray="4 6"
                  strokeWidth="1"
                />
                <text
                  x={viewWidth - padRight - 4}
                  y={Math.max(12, y - 4)}
                  textAnchor="end"
                  className="chart-axis-label"
                >
                  {formatSpeed(gridLabels[i])}
                </text>
              </g>
            );
          })}

          {/* 面积与发光曲线 */}
          {downArea && <path d={downArea} fill="url(#downFillGrad)" />}
          {upArea && <path d={upArea} fill="url(#upFillGrad)" />}
          {downLine && (
            <path
              d={downLine}
              fill="none"
              stroke="var(--accent-cyan)"
              strokeWidth="2.6"
              strokeLinecap="round"
              filter="url(#neonGlow)"
            />
          )}
          {upLine && (
            <path
              d={upLine}
              fill="none"
              stroke="var(--accent-pink)"
              strokeWidth="2.2"
              strokeLinecap="round"
              filter="url(#neonGlow)"
            />
          )}

          {/* 交互定位线 */}
          {activeDownCoord && activeUpCoord && (
            <g>
              <line
                x1={activeDownCoord.x}
                x2={activeDownCoord.x}
                y1={padTop}
                y2={padTop + plotH}
                stroke="var(--accent-purple)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <circle
                cx={activeDownCoord.x}
                cy={activeDownCoord.y}
                r="4.5"
                fill="var(--accent-cyan)"
                stroke="#fff"
                strokeWidth="2"
              />
              <circle
                cx={activeUpCoord.x}
                cy={activeUpCoord.y}
                r="4"
                fill="var(--accent-pink)"
                stroke="#fff"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>

        {activePoint && activeDownCoord && (
          <div
            className="chart-tooltip"
            style={{
              left: `${Math.min(76, Math.max(8, (activeDownCoord.x / viewWidth) * 100))}%`,
            }}
          >
            <div className="chart-tooltip-time">{activePoint.time}</div>
            <div className="chart-tooltip-row down">↓ {formatSpeed(activePoint.down)}</div>
            <div className="chart-tooltip-row up">↑ {formatSpeed(activePoint.up)}</div>
          </div>
        )}
      </div>

      <div className="traffic-chart-footer">
        <span>{data[0]?.time || '--:--:--'}</span>
        <span>实时波形 · 60s 滑动观测窗</span>
        <span>{data[data.length - 1]?.time || '--:--:--'}</span>
      </div>
    </div>
  );
};
