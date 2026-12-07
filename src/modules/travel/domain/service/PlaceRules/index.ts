import { PlaceCost } from '@travel/domain/entity/TripPlaceEntity';

export const MAPS_URL_MAX = 2048;

// Spec 149 FR 6: https only, Google Maps hosts only. The server never fetches it.
export function isMapsUrlValid(value: string): boolean {
  if (value.length > MAPS_URL_MAX) {
    return false;
  }

  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (url.protocol !== 'https:') {
    return false;
  }

  const host = url.hostname.toLowerCase();

  if (host === 'google.com' || host === 'www.google.com') {
    return url.pathname.startsWith('/maps');
  }
  if (host === 'goo.gl') {
    return url.pathname.startsWith('/maps');
  }

  return host === 'maps.app.goo.gl' || /^maps\.google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host);
}

// FR 5: BRL or the trip's currency.
export function isCostCurrencyAllowed(cost: PlaceCost, tripCurrency: null | string): boolean {
  return cost.currency === 'BRL' || (tripCurrency !== null && cost.currency === tripCurrency);
}

// Spec 059 style: trimmed, empty becomes null.
export function normalizeOptional(value: null | string | undefined): null | string {
  if (value === undefined || value === null) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed === '' ? null : trimmed;
}

// FR 13: any date is accepted; rating and recommend need a date.
export function visitRefused(input: {
  rating?: null | number;
  recommend?: boolean | null;
  visitedOn?: null | string;
}): boolean {
  return !input.visitedOn && (input.rating != null || input.recommend != null);
}
