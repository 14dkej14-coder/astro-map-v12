import { formatAzimuth, formatTime, type AstroSnapshot, type DisplayMode } from '../lib/astro';

interface EphemerisGridProps {
  snapshot: AstroSnapshot;
  mode: DisplayMode;
}

export function EphemerisGrid({ snapshot, mode }: EphemerisGridProps) {
  const showSun = mode === 'all' || mode === 'sun';
  const showMoon = mode === 'all' || mode === 'moon';
  const showNight = mode === 'all' || mode === 'night';

  const moonriseText = snapshot.moonrise
    ? formatTime(snapshot.moonrise)
    : snapshot.moonAlwaysUp
      ? '종일 뜸'
      : '--:--';
  const moonsetText = snapshot.moonset
    ? formatTime(snapshot.moonset)
    : snapshot.moonAlwaysDown
      ? '종일 짐'
      : '--:--';

  const mwWindow = `${snapshot.mwRise ? formatTime(snapshot.mwRise) : '--'} / ${
    snapshot.mwSet ? formatTime(snapshot.mwSet) : '--'
  }`;

  const moonPct = Math.round(snapshot.moonFraction * 100);

  return (
    <div className="grid grid-cols-2 border-t border-slate-800/90">
      {/* 일출 */}
      <div
        className={`p-3 border-b border-r border-slate-800/90 transition-opacity duration-150 ${
          showSun ? 'opacity-100' : 'opacity-35'
        }`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-400">
          <span className="inline-block w-2 h-2 rounded-[2px] bg-amber-500 shrink-0" aria-hidden="true" />
          <span>일출</span>
        </div>
        <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100 leading-tight">
          {formatTime(snapshot.sunrise)}
        </div>
        <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-400">
          방위 {formatAzimuth(snapshot.sunriseAz)}
        </div>
      </div>

      {/* 일몰 */}
      <div
        className={`p-3 border-b border-slate-800/90 transition-opacity duration-150 ${
          showSun ? 'opacity-100' : 'opacity-35'
        }`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-400">
          <span className="inline-block w-2 h-2 rounded-[2px] bg-orange-400 shrink-0" aria-hidden="true" />
          <span>일몰</span>
        </div>
        <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100 leading-tight">
          {formatTime(snapshot.sunset)}
        </div>
        <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-400">
          방위 {formatAzimuth(snapshot.sunsetAz)}
        </div>
      </div>

      {/* 월출 */}
      <div
        className={`p-3 border-b border-r border-slate-800/90 transition-opacity duration-150 ${
          showMoon ? 'opacity-100' : 'opacity-35'
        }`}
      >
        <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-rose-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-[2px] bg-rose-500 shrink-0" aria-hidden="true" />
            <span>월출</span>
          </span>
          <span className="font-mono tabular-nums text-[10px] text-slate-400">{moonPct}%</span>
        </div>
        <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100 leading-tight">
          {moonriseText}
        </div>
        <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-400">
          방위 {formatAzimuth(snapshot.moonriseAz)}
        </div>
      </div>

      {/* 월몰 */}
      <div
        className={`p-3 border-b border-slate-800/90 transition-opacity duration-150 ${
          showMoon ? 'opacity-100' : 'opacity-35'
        }`}
      >
        <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-rose-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-[2px] bg-red-400 shrink-0" aria-hidden="true" />
            <span>월몰</span>
          </span>
          <span className="text-[10px] text-slate-400 truncate">{snapshot.moonPhaseLabel}</span>
        </div>
        <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100 leading-tight">
          {moonsetText}
        </div>
        <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-400">
          방위 {formatAzimuth(snapshot.moonsetAz)}
        </div>
      </div>

      {/* 은하수 중심 */}
      <div
        className={`p-3 border-r border-slate-800/90 transition-opacity duration-150 ${
          showNight ? 'opacity-100' : 'opacity-35'
        }`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-violet-400">
          <span className="inline-block w-2 h-2 rounded-[2px] bg-violet-500 shrink-0" aria-hidden="true" />
          <span>은하수 중심</span>
        </div>
        <div className="mt-1 font-mono tabular-nums text-[15px] font-semibold text-slate-100 leading-tight pt-0.5">
          {mwWindow}
        </div>
        <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-400">
          방위 {formatAzimuth(snapshot.mwNow.azimuthDeg)}
        </div>
        <div
          className={`mt-0.5 font-mono tabular-nums text-[11px] ${
            snapshot.mwNow.altitudeDeg >= 0 ? 'text-violet-300' : 'text-slate-500'
          }`}
        >
          고도 {snapshot.mwNow.altitudeDeg.toFixed(1)}°
          {snapshot.mwNow.altitudeDeg < 0 ? ' · 지평선 아래' : ''}
        </div>
      </div>

      {/* 북극성 */}
      <div
        className={`p-3 transition-opacity duration-150 ${showNight ? 'opacity-100' : 'opacity-35'}`}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-sky-400">
          <span className="inline-block w-2 h-2 rounded-[2px] bg-sky-500 shrink-0" aria-hidden="true" />
          <span>북극성</span>
        </div>
        <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-100 leading-tight">
          0.0° (N)
        </div>
        <div className="mt-0.5 font-mono tabular-nums text-[11px] text-slate-400">방위 0.0° (N)</div>
        <div className="mt-0.5 font-mono tabular-nums text-[11px] text-sky-300">
          고도 약 {snapshot.polarisAlt.toFixed(1)}°
        </div>
      </div>
    </div>
  );
}
