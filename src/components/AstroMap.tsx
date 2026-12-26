import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Crosshair, CircleDot } from 'lucide-react';
import {
  getDestinationFromNorth,
  type AstroSnapshot,
  type DisplayMode,
  type MapLayerType,
} from '../lib/astro';

interface AstroMapProps {
  snapshot: AstroSnapshot;
  mode: DisplayMode;
  layerType: MapLayerType;
  showRangeRings: boolean;
  recenterNonce: number;
  onSelectCoord: (lat: number, lng: number) => void;
  onChangeLayer: (layer: MapLayerType) => void;
  onToggleRangeRings: () => void;
  onRecenter: () => void;
  onTileError: (message: string) => void;
}

const SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const STREET_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

const RANGE_RINGS_KM = [1, 3, 5, 10];

export function AstroMap({
  snapshot,
  mode,
  layerType,
  showRangeRings,
  recenterNonce,
  onSelectCoord,
  onChangeLayer,
  onToggleRangeRings,
  onRecenter,
  onTileError,
}: AstroMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const pinRef = useRef<L.Marker | null>(null);
  const linesGroupRef = useRef<L.LayerGroup | null>(null);
  const ringsGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectCoordRef = useRef(onSelectCoord);
  const onTileErrorRef = useRef(onTileError);
  const [cursorCoord, setCursorCoord] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    onSelectCoordRef.current = onSelectCoord;
  }, [onSelectCoord]);

  useEffect(() => {
    onTileErrorRef.current = onTileError;
  }, [onTileError]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [snapshot.lat, snapshot.lng],
      zoom: 14,
      maxZoom: 21,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const satLayer = L.tileLayer(SATELLITE_URL, {
      attribution: 'Tiles &copy; Esri',
      maxNativeZoom: 17,
      maxZoom: 21,
    });

    const streetLayer = L.tileLayer(STREET_URL, {
      attribution: 'Tiles &copy; Esri',
      maxNativeZoom: 16,
      maxZoom: 21,
    });

    let tileErrorReported = false;
    const handleTileErr = () => {
      if (!tileErrorReported) {
        tileErrorReported = true;
        onTileErrorRef.current(
          '일부 지도 타일을 불러오지 못했습니다. 우측 상단에서 위성/도로 레이어를 전환해 보세요.',
        );
      }
    };
    satLayer.on('tileerror', handleTileErr);
    streetLayer.on('tileerror', handleTileErr);

    satLayer.addTo(map);

    const ringsGroup = L.layerGroup().addTo(map);
    const linesGroup = L.layerGroup().addTo(map);

    // Draggable high-contrast pin using crisp DivIcon so no missing default icon PNGs
    const pinIcon = L.divIcon({
      className: '',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
      html: `<div style="width:20px;height:20px;border-radius:50%;background:#ef4444;border:2.5px solid #f8fafc;box-shadow:0 0 0 2px #0b0e17,0 2px 6px rgba(0,0,0,0.65);cursor:grab;"></div>`,
    });

    const pin = L.marker([snapshot.lat, snapshot.lng], {
      icon: pinIcon,
      draggable: true,
      zIndexOffset: 1000,
    }).addTo(map);

    pin.on('dragend', () => {
      const pos = pin.getLatLng();
      onSelectCoordRef.current(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      onSelectCoordRef.current(e.latlng.lat, e.latlng.lng);
    });

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoord({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    map.on('mouseout', () => {
      setCursorCoord(null);
    });

    mapRef.current = map;
    satLayerRef.current = satLayer;
    streetLayerRef.current = streetLayer;
    pinRef.current = pin;
    linesGroupRef.current = linesGroup;
    ringsGroupRef.current = ringsGroup;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(containerRef.current);

    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      satLayerRef.current = null;
      streetLayerRef.current = null;
      pinRef.current = null;
      linesGroupRef.current = null;
      ringsGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch active tile layer
  useEffect(() => {
    const map = mapRef.current;
    const sat = satLayerRef.current;
    const street = streetLayerRef.current;
    if (!map || !sat || !street) return;

    if (layerType === 'satellite') {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(sat)) sat.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(street)) street.addTo(map);
    }
  }, [layerType]);

  // Pan map when GPS / saved spot / manual recenter is triggered
  useEffect(() => {
    const map = mapRef.current;
    if (!map || recenterNonce === 0) return;
    map.setView([snapshot.lat, snapshot.lng], Math.max(map.getZoom(), 13), { animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterNonce]);

  // Update center pin, optional range rings, and azimuth rays
  useEffect(() => {
    const pin = pinRef.current;
    const linesGroup = linesGroupRef.current;
    const ringsGroup = ringsGroupRef.current;
    if (!pin || !linesGroup || !ringsGroup) return;

    pin.setLatLng([snapshot.lat, snapshot.lng]);

    // Concentric range rings
    ringsGroup.clearLayers();
    if (showRangeRings) {
      RANGE_RINGS_KM.forEach((km) => {
        L.circle([snapshot.lat, snapshot.lng], {
          radius: km * 1000,
          color: '#cbd5e1',
          weight: 1,
          opacity: 0.35,
          dashArray: '4 6',
          fill: false,
          interactive: false,
        }).addTo(ringsGroup);

        const labelPos = getDestinationFromNorth(snapshot.lat, snapshot.lng, Math.PI, km);
        L.tooltip({
          permanent: true,
          direction: 'center',
          className: 'astro-dir-label range-ring-label',
        })
          .setLatLng(labelPos)
          .setContent(`${km} km`)
          .addTo(ringsGroup);
      });
    }

    // Azimuth rays
    linesGroup.clearLayers();

    const drawRayFromNorth = (
      bearingRad: number,
      color: string,
      labelClass: string,
      labelText: string,
      labelDistKm: number,
      dashArray?: string,
    ) => {
      const end = getDestinationFromNorth(snapshot.lat, snapshot.lng, bearingRad, 18);
      const labelPos = getDestinationFromNorth(snapshot.lat, snapshot.lng, bearingRad, labelDistKm);

      L.polyline(
        [
          [snapshot.lat, snapshot.lng],
          end,
        ],
        {
          color,
          weight: 3,
          opacity: 0.92,
          dashArray,
          interactive: false,
        },
      ).addTo(linesGroup);

      L.tooltip({
        permanent: true,
        direction: 'center',
        className: `astro-dir-label ${labelClass}`,
      })
        .setLatLng(labelPos)
        .setContent(labelText)
        .addTo(linesGroup);
    };

    if (mode === 'sun' || mode === 'all') {
      if (snapshot.sunriseAz !== null) {
        drawRayFromNorth(
          (snapshot.sunriseAz * Math.PI) / 180,
          '#f59e0b',
          'sun',
          `일출→ ${snapshot.sunriseAz.toFixed(0)}°`,
          1.35,
        );
      }
      if (snapshot.sunsetAz !== null) {
        drawRayFromNorth(
          (snapshot.sunsetAz * Math.PI) / 180,
          '#f59e0b',
          'sun',
          `←일몰 ${snapshot.sunsetAz.toFixed(0)}°`,
          2.55,
        );
      }
    }

    if (mode === 'moon' || mode === 'all') {
      if (snapshot.moonriseAz !== null) {
        drawRayFromNorth(
          (snapshot.moonriseAz * Math.PI) / 180,
          '#ef4444',
          'moon',
          `월출→ ${snapshot.moonriseAz.toFixed(0)}°`,
          1.95,
        );
      }
      if (snapshot.moonsetAz !== null) {
        drawRayFromNorth(
          (snapshot.moonsetAz * Math.PI) / 180,
          '#ef4444',
          'moon',
          `←월몰 ${snapshot.moonsetAz.toFixed(0)}°`,
          3.15,
        );
      }
    }

    if (mode === 'night' || mode === 'all') {
      drawRayFromNorth(0, '#0ea5e9', 'polaris', '★ 북극성 0.0° (N)', 2.25, '6, 6');
      const isUp = snapshot.mwNow.altitudeDeg >= 0;
      const mwText = isUp
        ? `은하수 ${snapshot.mwNow.azimuthDeg.toFixed(0)}° (${snapshot.mwNow.altitudeDeg.toFixed(0)}°)`
        : `은하수 ${snapshot.mwNow.azimuthDeg.toFixed(0)}° (지평선 아래)`;
      drawRayFromNorth(
        snapshot.mwNow.azimuthFromNorth,
        '#8b5cf6',
        isUp ? 'mw' : 'mw-below',
        mwText,
        2.85,
        isUp ? undefined : '4, 6',
      );
    }
  }, [snapshot, mode, showRangeRings]);

  return (
    <div className="relative flex-1 w-full h-full min-h-[420px]">
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Top-right floating map controls */}
      <div className="absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
        <div className="flex items-center gap-0.5 p-1 bg-[#111624]/92 backdrop-blur-sm border border-slate-700/90 rounded-md">
          <Layers className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1 shrink-0" aria-hidden="true" />
          <button
            type="button"
            onClick={() => onChangeLayer('satellite')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              layerType === 'satellite'
                ? 'bg-slate-100 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            위성
          </button>
          <button
            type="button"
            onClick={() => onChangeLayer('street')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              layerType === 'street'
                ? 'bg-slate-100 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            지도(도로)
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRangeRings}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-md backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showRangeRings
                ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200'
                : 'bg-[#111624]/92 border-slate-700/90 text-slate-300 hover:text-white hover:border-slate-500'
            }`}
            title="관측 지점 기준 1, 3, 5, 10 km 거리 링 표시"
          >
            <CircleDot className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>거리 링</span>
          </button>

          <button
            type="button"
            onClick={onRecenter}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#111624]/92 border border-slate-700/90 rounded-md text-slate-300 hover:text-white hover:border-slate-500 backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="선택한 관측 지점으로 지도 중심 이동"
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>핀 중심</span>
          </button>
        </div>
      </div>

      {/* Bottom-left live cursor coordinates & interaction hint */}
      <div className="absolute bottom-3 left-3 z-[400] px-2.5 py-1.5 bg-[#0b0e17]/88 backdrop-blur-sm border border-slate-700/80 rounded-md text-[11px] font-mono tabular-nums text-slate-300 pointer-events-none">
        {cursorCoord ? (
          <span>
            {cursorCoord.lat.toFixed(4)}°N, {cursorCoord.lng.toFixed(4)}°E
          </span>
        ) : (
          <span className="font-sans text-slate-300">지도를 클릭하거나 핀을 드래그해 관측 위치 변경</span>
        )}
      </div>
    </div>
  );
}
