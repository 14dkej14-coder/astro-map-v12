import { useRef, type PointerEvent } from 'react';
import type { MilkyWaySample } from '../lib/astro';

interface AltitudeChartProps {
  curve: MilkyWaySample[];
  currentOffsetMin: number;
  onChangeOffset: (min: number) => void;
}

export function AltitudeChart({ curve, currentOffsetMin, onChangeOffset }: AltitudeChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const width = 320;
  const height = 96;
  const padLeft = 28;
  const padRight = 10;
  const padTop = 10;
  const padBottom = 18;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const minAlt = -75;
  const maxAlt = 45;

  const xForMin = (min: number) => padLeft + (min / 540) * plotW;
  const yForAlt = (alt: number) => {
    const clamped = Math.max(minAlt, Math.min(maxAlt, alt));
    return padTop + ((maxAlt - clamped) / (maxAlt - minAlt)) * plotH;
  };

  const horizonY = yForAlt(0);

  const linePath = curve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xForMin(pt.offsetMin).toFixed(1)} ${yForAlt(pt.altitudeDeg).toFixed(1)}`)
    .join(' ');

  // Shaded area strictly above 0° horizon
  const areaPath =
    curve.length > 0
      ? [
          `M ${xForMin(curve[0].offsetMin).toFixed(1)} ${horizonY.toFixed(1)}`,
          ...curve.map(
            (pt) =>
              `L ${xForMin(pt.offsetMin).toFixed(1)} ${Math.min(horizonY, yForAlt(pt.altitudeDeg)).toFixed(1)}`,
          ),
          `L ${xForMin(curve[curve.length - 1].offsetMin).toFixed(1)} ${horizonY.toFixed(1)}`,
          'Z',
        ].join(' ')
      : '';

  const activeSample =
    curve.find((pt) => pt.offsetMin === currentOffsetMin) ??
    curve.reduce((best, pt) =>
      Math.abs(pt.offsetMin - currentOffsetMin) < Math.abs(best.offsetMin - currentOffsetMin) ? pt : best,
    );

  const activeX = xForMin(activeSample.offsetMin);
  const activeY = yForAlt(activeSample.altitudeDeg);

  const handleScrub = (clientX: number) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * width;
    const ratio = Math.max(0, Math.min(1, (relX - padLeft) / plotW));
    const snapped = Math.round((ratio * 540) / 10) * 10;
    onChangeOffset(snapped);
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    handleScrub(e.clientX);
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (e.buttons !== 1) return;
    handleScrub(e.clientX);
  };

  const gridAlts = [-60, -30, 0, 30];
  const timeTicks = [
    { min: 0, label: '20시' },
    { min: 180, label: '23시' },
    { min: 360, label: '02시' },
    { min: 540, label: '05시' },
  ];

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-[96px] cursor-ew-resize select-none touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      role="img"
      aria-label="은하수 중심 야간 고도 변화 그래프"
    >
      {/* Background grid lines */}
      {gridAlts.map((alt) => {
        const y = yForAlt(alt);
        const isHorizon = alt === 0;
        return (
          <g key={alt}>
            <line
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke={isHorizon ? '#64748b' : '#1e293b'}
              strokeWidth="1"
              strokeDasharray={isHorizon ? '3 3' : undefined}
            />
            <text
              x={padLeft - 4}
              y={y}
              textAnchor="end"
              dominantBaseline="central"
              className="font-mono text-[9px]"
              fill={isHorizon ? '#cbd5e1' : '#64748b'}
            >
              {alt}°
            </text>
          </g>
        );
      })}

      {/* Above-horizon visibility fill */}
      {areaPath && <path d={areaPath} fill="rgba(139, 92, 246, 0.22)" />}

      {/* Altitude line */}
      <path d={linePath} fill="none" stroke="#a78bfa" strokeWidth="1.75" strokeLinejoin="round" />

      {/* Active time vertical cursor */}
      <line
        x1={activeX}
        y1={padTop}
        x2={activeX}
        y2={height - padBottom}
        stroke="#e2e8f0"
        strokeWidth="1"
        strokeDasharray="2 2"
        opacity="0.7"
      />
      <circle
        cx={activeX}
        cy={activeY}
        r="4"
        fill={activeSample.altitudeDeg >= 0 ? '#a78bfa' : '#475569'}
        stroke="#0b0e17"
        strokeWidth="1.5"
      />

      {/* X axis time labels */}
      {timeTicks.map(({ min, label }) => (
        <text
          key={min}
          x={xForMin(min)}
          y={height - 4}
          textAnchor={min === 0 ? 'start' : min === 540 ? 'end' : 'middle'}
          className="font-mono text-[9px]"
          fill="#64748b"
        >
          {label}
        </text>
      ))}
    </svg>
  );
}
