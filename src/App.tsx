import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LocateFixed,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeAstroSnapshot,
  DEFAULT_DATE,
  DEFAULT_LAT,
  DEFAULT_LNG,
  DEFAULT_SLIDER_MIN,
  formatAzimuth,
  formatTime,
  getGoogleMapsUrl,
  shiftDateStr,
  toDateStr,
  type DisplayMode,
  type MapLayerType,
  type SavedSpot,
} from './lib/astro';
import { AstroMap } from './components/AstroMap';
import { AltitudeChart } from './components/AltitudeChart';
import { CompassDial } from './components/CompassDial';
import { EphemerisGrid } from './components/EphemerisGrid';

const SPOTS_STORAGE_KEY = 'astro-azimuth-saved-spots-v1';
const LAST_POS_STORAGE_KEY = 'astro-azimuth-last-pos-v1';

const MODE_OPTIONS: { id: DisplayMode; label: string }[] = [
  { id: 'sun', label: '해' },
  { id: 'moon', label: '달' },
  { id: 'night', label: '은하수·북극성' },
  { id: 'all', label: '모두' },
];

function loadInitialCoords(): { lat: number; lng: number } {
  try {
    const raw = localStorage.getItem(LAST_POS_STORAGE_KEY);
    if (!raw) return { lat: DEFAULT_LAT, lng: DEFAULT_LNG };
    const parsed = JSON.parse(raw) as { lat?: number; lng?: number };
    if (
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lng)
    ) {
      return { lat: parsed.lat, lng: parsed.lng };
    }
  } catch {
    // ignore storage errors
  }
  return { lat: DEFAULT_LAT, lng: DEFAULT_LNG };
}

function loadSavedSpots(): SavedSpot[] {
  try {
    const raw = localStorage.getItem(SPOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedSpot =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedSpot).id === 'string' &&
        typeof (item as SavedSpot).name === 'string' &&
        typeof (item as SavedSpot).lat === 'number' &&
        typeof (item as SavedSpot).lng === 'number',
    );
  } catch {
    return [];
  }
}

export default function App() {
  const initialCoords = useMemo(() => loadInitialCoords(), []);
  const [lat, setLat] = useState<number>(initialCoords.lat);
  const [lng, setLng] = useState<number>(initialCoords.lng);
  const [dateStr, setDateStr] = useState<string>(DEFAULT_DATE);
  const [sliderMin, setSliderMin] = useState<number>(DEFAULT_SLIDER_MIN);
  const [mode, setMode] = useState<DisplayMode>('all');
  const [layerType, setLayerType] = useState<MapLayerType>('satellite');
  const [showRangeRings, setShowRangeRings] = useState<boolean>(false);
  const [recenterNonce, setRecenterNonce] = useState<number>(0);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locating, setLocating] = useState<boolean>(false);

  const [savedSpots, setSavedSpots] = useState<SavedSpot[]>(() => loadSavedSpots());
  const [newSpotName, setNewSpotName] = useState<string>('');
  const [showManualCoord, setShowManualCoord] = useState<boolean>(false);
  const [manualLat, setManualLat] = useState<string>(initialCoords.lat.toFixed(5));
  const [manualLng, setManualLng] = useState<string>(initialCoords.lng.toFixed(5));

  // Persist last pinned location
  useEffect(() => {
    try {
      localStorage.setItem(LAST_POS_STORAGE_KEY, JSON.stringify({ lat, lng }));
    } catch {
      // ignore storage errors
    }
    setManualLat(lat.toFixed(5));
    setManualLng(lng.toFixed(5));
  }, [lat, lng]);

  // Persist bookmarked spots
  useEffect(() => {
    try {
      localStorage.setItem(SPOTS_STORAGE_KEY, JSON.stringify(savedSpots));
    } catch {
      // ignore storage errors
    }
  }, [savedSpots]);

  const snapshot = useMemo(
    () => computeAstroSnapshot(dateStr, sliderMin, lat, lng),
    [dateStr, sliderMin, lat, lng],
  );

  const googleMapsUrl = useMemo(() => getGoogleMapsUrl(lat, lng), [lat, lng]);

  const handleSelectCoord = useCallback((nextLat: number, nextLng: number) => {
    const clampedLat = Math.max(-85, Math.min(85, nextLat));
    const clampedLng = Math.max(-180, Math.min(180, nextLng));
    setLat(clampedLat);
    setLng(clampedLng);
  }, []);

  const handleGpsLocate = useCallback(() => {
    if (!navigator.geolocation) {
      setErrorMsg('이 브라우저는 위치(GPS) 기능을 지원하지 않습니다.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setRecenterNonce((n) => n + 1);
      },
      (err) => {
        setLocating(false);
        setErrorMsg(`현재 위치를 가져오지 못했습니다. (${err.message})`);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  const handleManualCoordSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedLat = Number(manualLat);
    const parsedLng = Number(manualLng);
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -85 ||
      parsedLat > 85 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setErrorMsg('올바른 좌표 범위를 입력하세요 (위도 -85~85, 경도 -180~180).');
      return;
    }
    setErrorMsg(null);
    handleSelectCoord(parsedLat, parsedLng);
    setRecenterNonce((n) => n + 1);
    setShowManualCoord(false);
  };

  const handleSaveSpot = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newSpotName.trim();
    const label = trimmed || `관측지 ${savedSpots.length + 1}`;
    const spot: SavedSpot = {
      id: `${Date.now()}`,
      name: label,
      lat,
      lng,
      createdAt: Date.now(),
    };
    setSavedSpots((prev) => [spot, ...prev.slice(0, 19)]);
    setNewSpotName('');
  };

  const handleLoadSpot = (spot: SavedSpot) => {
    setLat(spot.lat);
    setLng(spot.lng);
    setRecenterNonce((n) => n + 1);
  };

  const handleDeleteSpot = (id: string) => {
    setSavedSpots((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="flex flex-col h-screen w-full overflow-hidden bg-[#0b0e17] text-slate-100">
      {/* Top Bar Contract: single clean row, concise brand title + primary external map action */}
      <header className="h-12 shrink-0 px-4 lg:px-5 flex items-center justify-between gap-4 bg-[#0b0e17] border-b border-slate-800/90 z-20">
        <span className="text-[15px] font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          통합 천문 방위각 지도
        </span>

        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-950 bg-slate-100 hover:bg-white rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>구글 지도 앱</span>
        </a>
      </header>

      {/* Dismissible error banner */}
      {errorMsg && (
        <div
          role="alert"
          className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 bg-rose-950/85 border-b border-rose-800/80 text-rose-200 text-xs"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="오류 메시지 닫기"
            className="p-0.5 text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split Console */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
        {/* Left Control & Ephemeris Console */}
        <aside className="order-2 lg:order-1 w-full lg:w-[372px] shrink-0 bg-[#111624] border-t lg:border-t-0 lg:border-r border-slate-800/90 flex flex-col lg:overflow-y-auto astro-scroll">
          {/* Mode Segmented Selector */}
          <div className="p-4 pb-3 border-b border-slate-800/90">
            <div className="text-[11px] font-medium text-slate-400 mb-2">표시 천체</div>
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#0b0e17] rounded-md border border-slate-800">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`py-1.5 px-1 text-xs font-medium rounded transition-colors whitespace-nowrap truncate cursor-pointer ${
                    mode === opt.id
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date & Night Observation Time Controls */}
          <div className="p-4 space-y-4 border-b border-slate-800/90">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="date-picker" className="text-[11px] font-medium text-slate-400">
                  관측 날짜
                </label>
                <button
                  type="button"
                  onClick={() => setDateStr(toDateStr(new Date()))}
                  className="text-[11px] text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
                >
                  오늘로 이동
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDateStr((prev) => shiftDateStr(prev, -1))}
                  aria-label="이전 날짜"
                  className="h-9 w-9 shrink-0 flex items-center justify-center rounded-md bg-[#0b0e17] border border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  id="date-picker"
                  type="date"
                  value={dateStr}
                  onChange={(e) => {
                    if (e.target.value) setDateStr(e.target.value);
                  }}
                  className="flex-1 h-9 px-2.5 rounded-md bg-[#0b0e17] border border-slate-700/80 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => setDateStr((prev) => shiftDateStr(prev, 1))}
                  aria-label="다음 날짜"
                  className="h-9 w-9 shrink-0 flex items-center justify-center rounded-md bg-[#0b0e17] border border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-2">
                <label htmlFor="time-slider" className="text-[11px] font-medium text-slate-400">
                  은하수 관측 시각
                </label>
                <span className="font-mono tabular-nums text-sm font-semibold text-violet-300">
                  {snapshot.sliderLabel}
                </span>
              </div>
              <input
                id="time-slider"
                type="range"
                min={0}
                max={540}
                step={10}
                value={sliderMin}
                onChange={(e) => setSliderMin(Number(e.target.value))}
                className="astro-slider"
              />
              <div className="flex justify-between mt-1.5 font-mono text-[10px] text-slate-500 tabular-nums">
                <span>20:00</span>
                <span>00:30</span>
                <span>05:00</span>
              </div>

              <div className="mt-2.5 pt-2 border-t border-slate-800/70">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                  <span>은하수 중심 고도 곡선</span>
                  <span className="font-mono tabular-nums">
                    {snapshot.mwNow.altitudeDeg.toFixed(1)}° · {formatAzimuth(snapshot.mwNow.azimuthDeg)}
                  </span>
                </div>
                <AltitudeChart
                  curve={snapshot.mwCurve}
                  currentOffsetMin={sliderMin}
                  onChangeOffset={setSliderMin}
                />
              </div>
            </div>
          </div>

          {/* 6-Cell Ephemeris Readouts */}
          <EphemerisGrid snapshot={snapshot} mode={mode} />

          {/* Polar Compass Summary Dial */}
          <div className="p-4 border-t border-slate-800/90">
            <div className="text-[11px] font-medium text-slate-400 mb-2.5">방위각 나침반 요약</div>
            <CompassDial snapshot={snapshot} mode={mode} />
          </div>

          {/* Location & GPS Actions */}
          <div className="p-4 border-t border-slate-800/90 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-medium text-slate-400">관측 좌표</div>
              <button
                type="button"
                onClick={() => setShowManualCoord((v) => !v)}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                {showManualCoord ? '입력 닫기' : '직접 입력'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 font-mono tabular-nums text-xs text-slate-200 bg-[#0b0e17] border border-slate-800 rounded-md px-3 py-2">
              <span>위도 {lat.toFixed(4)}</span>
              <span className="text-slate-600" aria-hidden="true">/</span>
              <span>경도 {lng.toFixed(4)}</span>
            </div>

            {showManualCoord && (
              <form onSubmit={handleManualCoordSubmit} className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  placeholder="위도"
                  aria-label="위도 직접 입력"
                  className="h-8 px-2.5 rounded-md bg-[#0b0e17] border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-cyan-400"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={manualLng}
                  onChange={(e) => setManualLng(e.target.value)}
                  placeholder="경도"
                  aria-label="경도 직접 입력"
                  className="h-8 px-2.5 rounded-md bg-[#0b0e17] border border-slate-700 text-xs font-mono tabular-nums text-slate-100 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="col-span-2 h-8 text-xs font-medium bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 text-cyan-200 rounded-md transition-colors cursor-pointer"
                >
                  좌표 이동
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={handleGpsLocate}
              disabled={locating}
              className="w-full h-9 flex items-center justify-center gap-1.5 text-xs font-medium bg-[#1e293b] hover:bg-[#27354c] disabled:opacity-60 border border-slate-700 rounded-md text-slate-100 transition-colors cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{locating ? '위치 확인 중...' : '현재 위치 (GPS)'}</span>
            </button>
          </div>

          {/* Saved Spots (localStorage) */}
          <div className="p-4 border-t border-slate-800/90 space-y-2.5">
            <div className="text-[11px] font-medium text-slate-400">저장된 관측지</div>
            <form onSubmit={handleSaveSpot} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newSpotName}
                onChange={(e) => setNewSpotName(e.target.value)}
                placeholder="현재 핀 이름 (예: 꽃지해수욕장)"
                maxLength={30}
                className="flex-1 min-w-0 h-8 px-2.5 rounded-md bg-[#0b0e17] border border-slate-700/80 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="h-8 px-2.5 shrink-0 inline-flex items-center gap-1 text-xs font-medium bg-[#0b0e17] hover:bg-slate-800 border border-slate-700/80 text-slate-200 rounded-md transition-colors cursor-pointer"
                title="현재 위치를 북마크로 저장"
              >
                <BookmarkPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>저장</span>
              </button>
            </form>

            {savedSpots.length > 0 ? (
              <ul className="divide-y divide-slate-800/80 border-t border-slate-800/80">
                {savedSpots.map((spot) => (
                  <li key={spot.id} className="flex items-center justify-between gap-2 py-2">
                    <button
                      type="button"
                      onClick={() => handleLoadSpot(spot)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left group cursor-pointer"
                    >
                      <MapPin
                        className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 shrink-0 transition-colors"
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs text-slate-200 group-hover:text-white truncate">
                          {spot.name}
                        </span>
                        <span className="block font-mono tabular-nums text-[10px] text-slate-500">
                          {spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSpot(spot.id)}
                      aria-label={`${spot.name} 삭제`}
                      className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-slate-500">
                자주 찾는 출사지나 관측 포인트를 저장해 빠르게 이동하세요.
              </p>
            )}
          </div>
        </aside>

        {/* Main Map Stage */}
        <main className="order-1 lg:order-2 flex-1 min-h-[56vh] lg:min-h-0 flex flex-col relative">
          {/* Compact mobile/tablet readout bar so key times stay visible alongside the map */}
          <div className="lg:hidden grid grid-cols-3 gap-x-2 gap-y-1.5 px-3 py-2 bg-[#111624] border-b border-slate-800/90 text-[11px]">
            <div className="flex items-center justify-between gap-1">
              <span className="text-amber-400 font-medium">일출</span>
              <span className="font-mono tabular-nums text-slate-100">{formatTime(snapshot.sunrise)}</span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-rose-400 font-medium">월출</span>
              <span className="font-mono tabular-nums text-slate-100">
                {snapshot.moonrise ? formatTime(snapshot.moonrise) : snapshot.moonAlwaysUp ? '종일' : '--:--'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-violet-400 font-medium">은하수</span>
              <span className="font-mono tabular-nums text-slate-100">
                {snapshot.mwNow.azimuthDeg.toFixed(0)}°
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-orange-400 font-medium">일몰</span>
              <span className="font-mono tabular-nums text-slate-100">{formatTime(snapshot.sunset)}</span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-red-400 font-medium">월몰</span>
              <span className="font-mono tabular-nums text-slate-100">
                {snapshot.moonset ? formatTime(snapshot.moonset) : snapshot.moonAlwaysDown ? '종일' : '--:--'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-sky-400 font-medium">북극성</span>
              <span className="font-mono tabular-nums text-slate-100">{snapshot.polarisAlt.toFixed(1)}°</span>
            </div>
          </div>

          <AstroMap
            snapshot={snapshot}
            mode={mode}
            layerType={layerType}
            showRangeRings={showRangeRings}
            recenterNonce={recenterNonce}
            onSelectCoord={handleSelectCoord}
            onChangeLayer={setLayerType}
            onToggleRangeRings={() => setShowRangeRings((v) => !v)}
            onRecenter={() => setRecenterNonce((n) => n + 1)}
            onTileError={(msg) => setErrorMsg(msg)}
          />
        </main>
      </div>
    </div>
  );
}
