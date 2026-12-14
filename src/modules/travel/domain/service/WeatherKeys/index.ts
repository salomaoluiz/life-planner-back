import { WEATHER_NORMALS_YEARS } from '@travel/domain/enum';

// Spec 158 FR 18: forecasts and normals are shared by place, keyed by the coordinates rounded to about 1 km.
export function locationKey(latitude: number, longitude: number): string {
  return `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
}

// FR 8: geocoding results are cached by the normalized name, the country and the language.
export function geocodeKey(name: string, countryCode: string, language: string): string {
  const normalized = name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

  return `${normalized}|${countryCode}|${language}`;
}

// FR 14: the last 10 complete years.
export function normalsRange(now: Date): { from: number; to: number } {
  const to = now.getUTCFullYear() - 1;

  return { from: to - WEATHER_NORMALS_YEARS + 1, to };
}

// "Today" at a place: its own calendar day, not the server's.
export function localDateIn(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    month: '2-digit',
    timeZone,
    year: 'numeric',
  }).format(now);
}
