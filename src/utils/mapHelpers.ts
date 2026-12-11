import type { Language } from '../types';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export const CAMPUS_POSITION: LatLngPoint = {
  lat: 13.3633,
  lng: 103.8564,
};

export function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function serializeRouteEndpoint(value: string | LatLngPoint | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (isValidCoordinate(value.lat, value.lng)) {
    return `${value.lat.toFixed(6)},${value.lng.toFixed(6)}`;
  }
  return '';
}

export function formatRouteDistance(meters: number, lang: Language): string {
  if (!Number.isFinite(meters) || meters < 0) {
    return lang === 'km' ? '០ ម.' : '0 m';
  }
  if (meters >= 1000) {
    const km = (meters / 1000).toFixed(1);
    return lang === 'km' ? `${km} គ.ម.` : `${km} km`;
  }
  const rounded = Math.round(meters);
  return lang === 'km' ? `${rounded} ម.` : `${rounded} m`;
}

export function formatRouteDuration(millis: number, lang: Language): string {
  if (!Number.isFinite(millis) || millis <= 0) {
    return lang === 'km' ? '១ នាទី' : '1 min';
  }
  const totalMinutes = Math.max(1, Math.round(millis / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    if (lang === 'km') {
      return minutes > 0 ? `${hours} ម៉ោង ${minutes} នាទី` : `${hours} ម៉ោង`;
    }
    return minutes > 0 ? `${hours} hr ${minutes} min` : `${hours} hr`;
  }
  return lang === 'km' ? `${totalMinutes} នាទី` : `${totalMinutes} min`;
}

export function buildMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function buildMapsSearchUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  const text = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError') ||
    text.includes('429')
  );
}
