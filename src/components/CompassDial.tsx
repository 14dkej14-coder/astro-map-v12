import type { AstroSnapshot, DisplayMode } from '../lib/astro';

interface CompassDialProps {
  snapshot: AstroSnapshot;
  mode: DisplayMode;
}

interface VectorItem {
  key: string;
  label: string;
  azDeg: number;
  color: string;
  dashed?: boolean;
  lengthFactor: number;
}

export function CompassDial({ snapshot, mode }: CompassDialProps) {
  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 76;

  const vectors: VectorItem[] = [];

  if (mode === 'sun' || mode === 'all') {
    if (snapshot.sunriseAz !== null) {
      vectors.push({
        key: 'sunrise',
        label: '일출',
        azDeg: snapshot.sunriseAz,
        color: '#f59e0b',
        lengthFactor: 0.9,
      });
    }
    if (snapshot.sunsetAz !== null) {
      vectors.push({
        key: 'sunset',
        label: '일몰',
        azDeg: snapshot.sunsetAz,
        color: '#fb923c',
        lengthFactor: 0.9,
      });
    }
  }

  if (mode === 'moon' || mode === 'all') {
    if (snapshot.moonriseAz !== null) {
      vectors.push({
        key: 'moonrise',
        label: '월출',
        azDeg: snapshot.moonriseAz,
        color: '#ef4444',
        lengthFactor: 0.82,
      });
    }
    if (snapshot.moonsetAz !== null) {
      vectors.push({
        key: 'moonset',
        label: '월몰',
        azDeg: snapshot.moonsetAz,
        color: '#f87171',
        lengthFactor: 0.82,
      });
    }
  }

  if (mode === 'night' || mode === 'all') {
    vectors.push({
      key: 'polaris',
      label: '북극성',
      azDeg: 0,
      color: '#38bdf8',
      dashed: true,
      lengthFactor: 0.96,
    });
    vectors.push({
      key: 'mw',
      label: '은하수',
      azDeg: snapshot.mwNow.azimuthDeg,
      color: '#a78bfa',
      dashed: snapshot.mwNow.altitudeDeg < 0,
      lengthFactor: snapshot.mwNow.altitudeDeg >= 0 ? 0.92 : 0.68,
    });
  }

  const polarToXY = (deg: number, r: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);
  const cardinals = [
    { deg: 0, text: 'N' },
    { deg: 90, text: 'E' },
    { deg: 180, text: 'S' },
    { deg: 270, text: 'W' },
  ];

  return (
    <div className="flex items-center gap-4">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-[152px] h-[152px] shrink-0 select-none"
        role="img"
        aria-label="천체 방위각 나침반 다이어그램"
      >
        {/* Outer & inner rings */}
        <circle cx={cx} cy={cy} r={outerR} fill="#0b0e17" stroke="#1e293b" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={outerR * 0.66} fill="none" stroke="#1e293b" strokeWidth="1" strokeDasharray="2 3" />
        <circle cx={cx} cy={cy} r={outerR * 0.33} fill="none" stroke="#1e293b" strokeWidth="1" />

        {/* Crosshair axes */}
        <line x1={cx} y1={cy - outerR} x2={cx} y2={cy + outerR} stroke="#1e293b" strokeWidth="1" />
        <line x1={cx - outerR} y1={cy} x2={cx + outerR} y2={cy} stroke="#1e293b" strokeWidth="1" />

        {/* Degree ticks */}
        {ticks.map((deg) => {
          const isMajor = deg % 90 === 0;
          const isMid = deg % 30 === 0;
          const inner = outerR - (isMajor ? 7 : isMid ? 5 : 3);
          const p1 = polarToXY(deg, inner);
          const p2 = polarToXY(deg, outerR);
          return (
            <line
              key={deg}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={isMajor ? '#64748b' : '#334155'}
              strokeWidth={isMajor ? 1.5 : 1}
            />
          );
        })}

        {/* Cardinal labels */}
        {cardinals.map(({ deg, text }) => {
          const pos = polarToXY(deg, outerR + 13);
          return (
            <text
              key={text}
              x={pos.x}
              y={pos.y}
              textAnchor="middle"
              dominantBaseline="central"
              className="font-mono text-[11px] font-semibold"
              fill={deg === 0 ? '#38bdf8' : '#94a3b8'}
            >
              {text}
            </text>
          );
        })}

        {/* Azimuth rays */}
        {vectors.map((vec) => {
          const end = polarToXY(vec.azDeg, outerR * vec.lengthFactor);
          return (
            <g key={vec.key}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke={vec.color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray={vec.dashed ? '4 3' : undefined}
              />
              <circle cx={end.x} cy={end.y} r="3.5" fill={vec.color} stroke="#0b0e17" strokeWidth="1" />
            </g>
          );
        })}

        {/* Observer center pin */}
        <circle cx={cx} cy={cy} r="4" fill="#ef4444" stroke="#f8fafc" strokeWidth="1.5" />
      </svg>

      {/* Compact numeric legend */}
      <div className="flex-1 min-w-0 space-y-1.5 text-xs">
        {vectors.map((vec) => (
          <div key={vec.key} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-slate-300 truncate">
              <span
                className="inline-block w-2.5 h-[2px] shrink-0"
                style={{
                  backgroundColor: vec.dashed ? 'transparent' : vec.color,
                  borderTop: vec.dashed ? `2px dashed ${vec.color}` : undefined,
                }}
                aria-hidden="true"
              />
              <span>{vec.label}</span>
            </span>
            <span className="font-mono tabular-nums text-slate-200 shrink-0">
              {vec.azDeg.toFixed(1)}°
            </span>
          </div>
        ))}
        {vectors.length === 0 && (
          <p className="text-slate-500 text-xs">표시할 방위선이 없습니다.</p>
        )}
      </div>
    </div>
  );
}
