import React, { useRef, useState } from 'react';
import { clamp, Point, RegressionStats } from '../utils/stats';

interface ScatterPlotProps {
  points: Point[];
  stats: RegressionStats;
  showGrid?: boolean;
  showMeans?: boolean;
  showRegression?: boolean;
  showResiduals?: boolean;
  interactiveMode?: 'none' | 'add' | 'drag';
  onAddPoint?: (x: number, y: number) => void;
  onMovePoint?: (id: string, x: number, y: number) => void;
  onRemovePoint?: (id: string) => void;
  caption?: string;
  ariaDescription?: string;
}

const VIEW_W = 460;
const VIEW_H = 380;
const PAD_LEFT = 50;
const PAD_RIGHT = 20;
const PAD_TOP = 20;
const PAD_BOTTOM = 46;
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM;

const DOMAIN_MIN = 0;
const DOMAIN_MAX = 10;
const TICKS = [0, 2, 4, 6, 8, 10];

function toSvgX(x: number): number {
  return PAD_LEFT + ((x - DOMAIN_MIN) / (DOMAIN_MAX - DOMAIN_MIN)) * PLOT_W;
}

function toSvgY(y: number): number {
  return PAD_TOP + PLOT_H - ((y - DOMAIN_MIN) / (DOMAIN_MAX - DOMAIN_MIN)) * PLOT_H;
}

function fromSvgCoords(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const rect = svg.getBoundingClientRect();
  const scaleX = VIEW_W / rect.width;
  const scaleY = VIEW_H / rect.height;
  const sx = (clientX - rect.left) * scaleX;
  const sy = (clientY - rect.top) * scaleY;
  const x = DOMAIN_MIN + ((sx - PAD_LEFT) / PLOT_W) * (DOMAIN_MAX - DOMAIN_MIN);
  const y = DOMAIN_MIN + ((PAD_TOP + PLOT_H - sy) / PLOT_H) * (DOMAIN_MAX - DOMAIN_MIN);
  return {
    x: Number(clamp(x, 0.15, 9.85).toFixed(2)),
    y: Number(clamp(y, 0.15, 9.85).toFixed(2)),
  };
}

function clippedRegressionLine(slope: number, intercept: number): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
} | null {
  const intersections: Array<{ x: number; y: number }> = [];

  // Left and right boundaries
  const yAtMinX = slope * DOMAIN_MIN + intercept;
  if (yAtMinX >= DOMAIN_MIN && yAtMinX <= DOMAIN_MAX) {
    intersections.push({ x: DOMAIN_MIN, y: yAtMinX });
  }
  const yAtMaxX = slope * DOMAIN_MAX + intercept;
  if (yAtMaxX >= DOMAIN_MIN && yAtMaxX <= DOMAIN_MAX) {
    intersections.push({ x: DOMAIN_MAX, y: yAtMaxX });
  }

  // Bottom and top boundaries
  if (Math.abs(slope) > 1e-8) {
    const xAtMinY = (DOMAIN_MIN - intercept) / slope;
    if (xAtMinY > DOMAIN_MIN && xAtMinY < DOMAIN_MAX) {
      intersections.push({ x: xAtMinY, y: DOMAIN_MIN });
    }
    const xAtMaxY = (DOMAIN_MAX - intercept) / slope;
    if (xAtMaxY > DOMAIN_MIN && xAtMaxY < DOMAIN_MAX) {
      intersections.push({ x: xAtMaxY, y: DOMAIN_MAX });
    }
  }

  if (intersections.length < 2) return null;
  intersections.sort((a, b) => a.x - b.x || a.y - b.y);
  const start = intersections[0];
  const end = intersections[intersections.length - 1];
  return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
}

export const ScatterPlot: React.FC<ScatterPlotProps> = ({
  points,
  stats,
  showGrid = true,
  showMeans = false,
  showRegression = false,
  showResiduals = false,
  interactiveMode = 'none',
  onAddPoint,
  onMovePoint,
  onRemovePoint,
  caption,
  ariaDescription,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const hoveredPoint = points.find((p) => p.id === (draggingId ?? hoveredId)) ?? null;
  const regLine =
    showRegression && stats.valid
      ? clippedRegressionLine(stats.slope, stats.intercept)
      : null;

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGRectElement>) => {
    if (interactiveMode !== 'add' || !onAddPoint || !svgRef.current) return;
    if (e.button !== 0) return;
    const { x, y } = fromSvgCoords(svgRef.current, e.clientX, e.clientY);
    onAddPoint(x, y);
  };

  const handlePointPointerDown = (e: React.PointerEvent<SVGCircleElement>, p: Point) => {
    if (interactiveMode === 'none') return;
    e.stopPropagation();
    if (e.shiftKey && onRemovePoint) {
      onRemovePoint(p.id);
      return;
    }
    if ((interactiveMode === 'drag' || interactiveMode === 'add') && onMovePoint && e.button === 0) {
      setDraggingId(p.id);
      (e.currentTarget as SVGCircleElement).setPointerCapture(e.pointerId);
    }
  };

  const handlePointPointerMove = (e: React.PointerEvent<SVGCircleElement>, p: Point) => {
    if (draggingId !== p.id || !onMovePoint || !svgRef.current) return;
    const { x, y } = fromSvgCoords(svgRef.current, e.clientX, e.clientY);
    onMovePoint(p.id, x, y);
  };

  const handlePointPointerUp = (e: React.PointerEvent<SVGCircleElement>) => {
    if (draggingId) {
      setDraggingId(null);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handlePointContextMenu = (e: React.MouseEvent<SVGCircleElement>, p: Point) => {
    if (interactiveMode !== 'none' && onRemovePoint) {
      e.preventDefault();
      onRemovePoint(p.id);
    }
  };

  // Tooltip smart placement so it never clips outside the viewBox
  let tooltipX = 0;
  let tooltipY = 0;
  if (hoveredPoint) {
    const px = toSvgX(hoveredPoint.x);
    const py = toSvgY(hoveredPoint.y);
    tooltipX = px > VIEW_W - 126 ? px - 104 : px + 10;
    tooltipY = py < 46 ? py + 12 : py - 33;
  }

  const equationLabel =
    stats.valid
      ? `ŷ = ${stats.slope.toFixed(2)}x ${stats.intercept >= 0 ? '+' : '−'} ${Math.abs(stats.intercept).toFixed(2)}`
      : '';

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[16px] font-bold text-[#14181f] whitespace-nowrap">
          Scatter Plot
        </span>
        <span className="text-[14px] text-[#334155] tabular-nums whitespace-nowrap">
          n = {points.length}
          {showRegression && stats.valid ? ` · ${equationLabel}` : ''}
        </span>
      </div>

      <div className="relative flex-1 flex items-center justify-center rounded-[4px] border-[1.5px] border-[#3d4854] bg-white p-1.5">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="w-full h-auto max-h-[420px] select-none touch-none"
          role="img"
          aria-label={ariaDescription ?? `Scatter plot containing ${points.length} data points`}
        >
          <title>Scatter Plot</title>
          <desc>{ariaDescription ?? `Scatter plot containing ${points.length} data points.`}</desc>
          <defs>
            <clipPath id="plot-area-clip">
              <rect x={PAD_LEFT} y={PAD_TOP} width={PLOT_W} height={PLOT_H} />
            </clipPath>
          </defs>

          {/* Plot background */}
          <rect
            x={PAD_LEFT}
            y={PAD_TOP}
            width={PLOT_W}
            height={PLOT_H}
            fill="#f7fafe"
            className={interactiveMode === 'add' ? 'cursor-crosshair' : ''}
            onPointerDown={handleBackgroundPointerDown}
          />

          {/* Gridlines */}
          {showGrid && (
            <g stroke="#dce5f0" strokeWidth="1">
              {TICKS.map((t) => (
                <React.Fragment key={`grid-${t}`}>
                  <line
                    x1={toSvgX(t)}
                    y1={PAD_TOP}
                    x2={toSvgX(t)}
                    y2={PAD_TOP + PLOT_H}
                  />
                  <line
                    x1={PAD_LEFT}
                    y1={toSvgY(t)}
                    x2={PAD_LEFT + PLOT_W}
                    y2={toSvgY(t)}
                  />
                </React.Fragment>
              ))}
            </g>
          )}

          {/* Mean crosshairs */}
          {showMeans && stats.valid && (
            <g clipPath="url(#plot-area-clip)">
              <line
                x1={toSvgX(stats.meanX)}
                y1={PAD_TOP}
                x2={toSvgX(stats.meanX)}
                y2={PAD_TOP + PLOT_H}
                stroke="#64748b"
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />
              <line
                x1={PAD_LEFT}
                y1={toSvgY(stats.meanY)}
                x2={PAD_LEFT + PLOT_W}
                y2={toSvgY(stats.meanY)}
                stroke="#64748b"
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />
              <text
                x={clamp(toSvgX(stats.meanX) + 5, PAD_LEFT + 4, PAD_LEFT + PLOT_W - 50)}
                y={PAD_TOP + 15}
                fontSize="12"
                fill="#475569"
              >
                x̄={stats.meanX.toFixed(1)}
              </text>
              <text
                x={PAD_LEFT + 5}
                y={clamp(toSvgY(stats.meanY) - 5, PAD_TOP + 14, PAD_TOP + PLOT_H - 6)}
                fontSize="12"
                fill="#475569"
              >
                ȳ={stats.meanY.toFixed(1)}
              </text>
            </g>
          )}

          {/* Residual segments */}
          {showResiduals && showRegression && stats.valid && (
            <g clipPath="url(#plot-area-clip)">
              {points.map((p) => {
                const yHat = stats.slope * p.x + stats.intercept;
                return (
                  <line
                    key={`res-${p.id}`}
                    x1={toSvgX(p.x)}
                    y1={toSvgY(p.y)}
                    x2={toSvgX(p.x)}
                    y2={toSvgY(yHat)}
                    stroke="#dc2626"
                    strokeOpacity="0.45"
                    strokeWidth="1.25"
                    strokeDasharray="2 2"
                  />
                );
              })}
            </g>
          )}

          {/* Least-squares regression line */}
          {regLine && (
            <line
              clipPath="url(#plot-area-clip)"
              x1={toSvgX(regLine.x1)}
              y1={toSvgY(regLine.y1)}
              x2={toSvgX(regLine.x2)}
              y2={toSvgY(regLine.y2)}
              stroke="#b91c1c"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}

          {/* Outer frame axes */}
          <rect
            x={PAD_LEFT}
            y={PAD_TOP}
            width={PLOT_W}
            height={PLOT_H}
            fill="none"
            stroke="#595959"
            strokeWidth="1.5"
            pointerEvents="none"
          />

          {/* Tick marks and numeric labels */}
          <g fill="#374151" fontSize="13">
            {TICKS.map((t) => (
              <React.Fragment key={`tick-${t}`}>
                <line
                  x1={toSvgX(t)}
                  y1={PAD_TOP + PLOT_H}
                  x2={toSvgX(t)}
                  y2={PAD_TOP + PLOT_H + 5}
                  stroke="#595959"
                  strokeWidth="1.25"
                />
                <text x={toSvgX(t)} y={PAD_TOP + PLOT_H + 20} textAnchor="middle">
                  {t}
                </text>

                <line
                  x1={PAD_LEFT - 5}
                  y1={toSvgY(t)}
                  x2={PAD_LEFT}
                  y2={toSvgY(t)}
                  stroke="#595959"
                  strokeWidth="1.25"
                />
                <text x={PAD_LEFT - 10} y={toSvgY(t) + 4.5} textAnchor="end">
                  {t}
                </text>
              </React.Fragment>
            ))}
          </g>

          {/* Axis titles */}
          <text
            x={PAD_LEFT + PLOT_W / 2}
            y={VIEW_H - 8}
            textAnchor="middle"
            fontSize="14"
            fontWeight="600"
            fill="#141414"
          >
            x
          </text>
          <text
            x={15}
            y={PAD_TOP + PLOT_H / 2}
            textAnchor="middle"
            fontSize="14"
            fontWeight="600"
            fill="#141414"
            transform={`rotate(-90 15 ${PAD_TOP + PLOT_H / 2})`}
          >
            y
          </text>

          {/* Data points */}
          <g clipPath="url(#plot-area-clip)">
            {points.map((p) => {
              const cx = toSvgX(p.x);
              const cy = toSvgY(p.y);
              const isActive = p.id === (draggingId ?? hoveredId);
              const isMovable = interactiveMode === 'drag' || interactiveMode === 'add';
              return (
                <g key={p.id}>
                  {isActive && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={9}
                      fill="#005596"
                      fillOpacity="0.16"
                      pointerEvents="none"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isActive ? 6 : points.length > 45 ? 4 : 4.8}
                    fill={isActive ? '#003e6e' : '#005596'}
                    fillOpacity="0.88"
                    stroke="#ffffff"
                    strokeWidth="1.2"
                    className={
                      isMovable
                        ? draggingId === p.id
                          ? 'cursor-grabbing'
                          : 'cursor-grab'
                        : 'cursor-default'
                    }
                    onPointerEnter={() => setHoveredId(p.id)}
                    onPointerLeave={() => {
                      if (draggingId !== p.id) setHoveredId(null);
                    }}
                    onPointerDown={(e) => handlePointPointerDown(e, p)}
                    onPointerMove={(e) => handlePointPointerMove(e, p)}
                    onPointerUp={handlePointPointerUp}
                    onContextMenu={(e) => handlePointContextMenu(e, p)}
                  />
                </g>
              );
            })}
          </g>

          {/* Mean centroid marker when means shown */}
          {showMeans && stats.valid && (
            <g pointerEvents="none">
              <circle
                cx={toSvgX(stats.meanX)}
                cy={toSvgY(stats.meanY)}
                r={5.5}
                fill="#ffffff"
                stroke="#1e293b"
                strokeWidth="2"
              />
              <circle cx={toSvgX(stats.meanX)} cy={toSvgY(stats.meanY)} r={2} fill="#1e293b" />
            </g>
          )}

          {/* Hover coordinate tooltip */}
          {hoveredPoint && (
            <g pointerEvents="none" transform={`translate(${tooltipX}, ${tooltipY})`}>
              <rect
                x={0}
                y={0}
                width={94}
                height={25}
                rx={4}
                fill="#141414"
                fillOpacity="0.92"
              />
              <text
                x={47}
                y={17}
                textAnchor="middle"
                fontSize="12.5"
                fill="#ffffff"
              >
                ({hoveredPoint.x.toFixed(1)}, {hoveredPoint.y.toFixed(1)})
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Quiet caption / legend strip directly underneath plot */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[14px] text-[#334155] min-h-[22px]">
        <span>{caption ?? 'Hover any point to read coordinates.'}</span>
        {(showRegression || showMeans) && (
          <div className="flex items-center gap-3 whitespace-nowrap">
            {showRegression && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3.5 h-[2.5px] bg-[#991b1b]" aria-hidden="true" />
                Best-fit line
              </span>
            )}
            {showMeans && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block w-3.5 h-0 border-t border-dashed border-[#475569]"
                  aria-hidden="true"
                />
                Mean (x̄, ȳ)
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
