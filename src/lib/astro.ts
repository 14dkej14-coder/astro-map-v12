import {
  getMoonIllumination,
  getMoonPosition,
  getMoonTimes,
  getPosition,
  getTimes,
} from 'suncalc';

export type DisplayMode = 'all' | 'sun' | 'moon' | 'night';

export type MapLayerType = 'satellite' | 'street';

export interface SavedSpot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  createdAt: number;
}

export interface HorizontalCoords {
  azimuthFromNorth: number; // radians clockwise from North
  azimuthDeg: number; // 0..360 degrees clockwise from North
  altitudeDeg: number; // -90..90 degrees
}

export interface MilkyWaySample {
  offsetMin: number;
  date: Date;
  label: string;
  azimuthDeg: number;
  altitudeDeg: number;
}

export interface AstroSnapshot {
  dateStr: string;
  offsetMin: number;
  selectedDate: Date;
  isNextDay: boolean;
  sliderLabel: string;
  lat: number;
  lng: number;
  sunrise: Date | null;
  sunset: Date | null;
  sunriseAz: number | null;
  sunsetAz: number | null;
  moonrise: Date | null;
  moonset: Date | null;
  moonAlwaysUp: boolean;
  moonAlwaysDown: boolean;
  moonriseAz: number | null;
  moonsetAz: number | null;
  moonFraction: number;
  moonPhaseLabel: string;
  mwRise: Date | null;
  mwSet: Date | null;
  mwNow: HorizontalCoords;
  mwCurve: MilkyWaySample[];
  polarisAlt: number;
}

export const DEFAULT_LAT = 36.311;
export const DEFAULT_LNG = 126.512;
export const DEFAULT_DATE = '2026-12-26';
export const DEFAULT_SLIDER_MIN = 120; // 22:00

// Galactic Center (Sagittarius A*) J2000 coordinates
export const MW_RA_HOURS = 17 + 45 / 60 + 40 / 3600;
export const MW_DEC_DEG = -(29 + 0 / 60 + 28 / 3600);

const COMPASS_DIRS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function getCompassLabel(deg: number): string {
  const idx = Math.round(normalizeDeg(deg) / 22.5) % 16;
  return COMPASS_DIRS[idx];
}

export function formatAzimuth(deg: number | null): string {
  if (deg === null || Number.isNaN(deg)) return '--°';
  const norm = normalizeDeg(deg);
  return `${norm.toFixed(1)}° (${getCompassLabel(norm)})`;
}

export function formatTime(d: Date | null | undefined): string {
  if (!d || Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function isValidDate(d: Date | null | undefined): d is Date {
  return Boolean(d && !Number.isNaN(d.getTime()));
}

export function parseDateStr(dateStr: string): [number, number, number] {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return [2026, 12, 26];
  }
  return [parts[0], parts[1], parts[2]];
}

export function toDateStr(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = parseDateStr(dateStr);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toDateStr(dt);
}

export function getMoonPhaseLabel(phase: number): string {
  if (phase < 0.03 || phase > 0.97) return '삭 (신월)';
  if (phase < 0.22) return '초승달';
  if (phase < 0.28) return '상현달';
  if (phase < 0.47) return '차오르는 달';
  if (phase < 0.53) return '보름달 (망)';
  if (phase < 0.72) return '기우는 달';
  if (phase < 0.78) return '하현달';
  return '그믐달';
}

export function getEquatorialToHorizontal(
  dateObj: Date,
  latDeg: number,
  lngDeg: number,
  raHours: number,
  decDeg: number,
): HorizontalCoords {
  const rad = Math.PI / 180;
  const jd = dateObj.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;

  let gmst = (280.46061837 + 360.98564736629 * d) % 360;
  if (gmst < 0) gmst += 360;

  let lst = (gmst + lngDeg) % 360;
  if (lst < 0) lst += 360;

  const raDeg = raHours * 15;
  const ha = (lst - raDeg) * rad;

  const lat = latDeg * rad;
  const dec = decDeg * rad;

  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const cosAlt = Math.cos(alt);
  const cosLat = Math.cos(lat);
  const denom = Math.abs(cosAlt * cosLat) < 1e-10 ? 1e-10 : cosAlt * cosLat;
  const cosAz = (Math.sin(dec) - Math.sin(alt) * Math.sin(lat)) / denom;
  let az = Math.acos(Math.max(-1, Math.min(1, cosAz)));
  if (Math.sin(ha) > 0) az = 2 * Math.PI - az;

  return {
    azimuthFromNorth: az,
    azimuthDeg: normalizeDeg((az * 180) / Math.PI),
    altitudeDeg: (alt * 180) / Math.PI,
  };
}

export function getDestinationFromNorth(
  lat: number,
  lng: number,
  bearingFromNorthRad: number,
  distKm = 15,
): [number, number] {
  const R = 6371;
  const lat1 = (lat * Math.PI) / 180;
  const lng1 = (lng * Math.PI) / 180;
  const d = distKm / R;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearingFromNorthRad),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearingFromNorthRad) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
    );
  return [(lat2 * 180) / Math.PI, (lng2 * 180) / Math.PI];
}

export function computeAstroSnapshot(
  dateStr: string,
  offsetMin: number,
  lat: number,
  lng: number,
): AstroSnapshot {
  const [y, m, d] = parseDateStr(dateStr);
  const selectedDate = new Date(y, m - 1, d, 20, offsetMin, 0);
  const isNextDay = selectedDate.getDate() !== d;
  const sliderLabel = `${isNextDay ? '익일 ' : ''}${formatTime(selectedDate)}`;

  const noonDate = new Date(y, m - 1, d, 12, 0, 0);
  const utcOffsetMin = -noonDate.getTimezoneOffset();
  const sunTimes = getTimes(noonDate, lat, lng, 0, utcOffsetMin);
  const moonTimes = getMoonTimes(noonDate, lat, lng, utcOffsetMin);
  const moonIllum = getMoonIllumination(selectedDate);

  const sunrise = isValidDate(sunTimes.sunrise) ? sunTimes.sunrise : null;
  const sunset = isValidDate(sunTimes.sunset) ? sunTimes.sunset : null;
  const moonrise = isValidDate(moonTimes.rise) ? moonTimes.rise : null;
  const moonset = isValidDate(moonTimes.set) ? moonTimes.set : null;

  // SunCalc v2 returns azimuth directly in degrees clockwise from North (0=N, 90=E, 180=S, 270=W)
  const sunriseAz = sunrise ? normalizeDeg(getPosition(sunrise, lat, lng).azimuth) : null;
  const sunsetAz = sunset ? normalizeDeg(getPosition(sunset, lat, lng).azimuth) : null;
  const moonriseAz = moonrise ? normalizeDeg(getMoonPosition(moonrise, lat, lng).azimuth) : null;
  const moonsetAz = moonset ? normalizeDeg(getMoonPosition(moonset, lat, lng).azimuth) : null;

  // Scan 20:00..05:00 in 10-minute increments for Milky Way rise/set & altitude curve
  let mwRise: Date | null = null;
  let mwSet: Date | null = null;
  let prevAlt: number | null = null;
  const mwCurve: MilkyWaySample[] = [];

  for (let min = 0; min <= 540; min += 10) {
    const dt = new Date(y, m - 1, d, 20, min, 0);
    const pos = getEquatorialToHorizontal(dt, lat, lng, MW_RA_HOURS, MW_DEC_DEG);
    if (prevAlt !== null) {
      if (prevAlt < 0 && pos.altitudeDeg >= 0 && !mwRise) mwRise = dt;
      if (prevAlt >= 0 && pos.altitudeDeg < 0 && !mwSet) mwSet = dt;
    }
    prevAlt = pos.altitudeDeg;
    mwCurve.push({
      offsetMin: min,
      date: dt,
      label: formatTime(dt),
      azimuthDeg: pos.azimuthDeg,
      altitudeDeg: pos.altitudeDeg,
    });
  }

  const mwNow = getEquatorialToHorizontal(selectedDate, lat, lng, MW_RA_HOURS, MW_DEC_DEG);

  return {
    dateStr,
    offsetMin,
    selectedDate,
    isNextDay,
    sliderLabel,
    lat,
    lng,
    sunrise,
    sunset,
    sunriseAz,
    sunsetAz,
    moonrise,
    moonset,
    moonAlwaysUp: Boolean(moonTimes.alwaysUp),
    moonAlwaysDown: Boolean(moonTimes.alwaysDown),
    moonriseAz,
    moonsetAz,
    moonFraction: moonIllum.fraction,
    moonPhaseLabel: getMoonPhaseLabel(moonIllum.phase),
    mwRise,
    mwSet,
    mwNow,
    mwCurve,
    polarisAlt: Math.max(0, lat),
  };
}

export function getGoogleMapsUrl(lat: number, lng: number): string {
  const latStr = lat.toFixed(6);
  const lngStr = lng.toFixed(6);
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    return `intent://maps.google.com/maps?q=${latStr},${lngStr}#Intent;scheme=https;package=com.google.android.apps.maps;end`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${latStr},${lngStr}`;
}
