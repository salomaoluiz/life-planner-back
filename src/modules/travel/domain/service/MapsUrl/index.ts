import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';

// Spec 149 FR 7 / spec 153 FR 8: the saved link, else a search with the name, the address, the destination and the
// country, joined by ", ". The backend twin of the app's `buildMapsUrl` (same cases tested on both sides).
export function mapsUrlForPlace(
  place: Pick<TripPlaceEntity, 'address' | 'mapsUrl' | 'name'>,
  where: { country?: string; destination?: string } = {},
): string {
  if (place.mapsUrl) {
    return place.mapsUrl;
  }

  const parts = [place.name, place.address, where.destination, where.country]
    .map((part) => part?.trim())
    .filter((part): part is string => !!part);

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`;
}
