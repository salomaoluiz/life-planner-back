import { VisitedPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';

export interface VisitedCursor {
  countryCode: string;
  destinationName: string;
  id: string;
  visitedOn: string;
}

// Spec 149 FR 20: order is country code, destination name, newest visit first, id.
export function compareVisited(
  a: Pick<VisitedCursor, 'countryCode' | 'destinationName' | 'id' | 'visitedOn'>,
  b: Pick<VisitedCursor, 'countryCode' | 'destinationName' | 'id' | 'visitedOn'>,
): number {
  return (
    a.countryCode.localeCompare(b.countryCode) ||
    a.destinationName.localeCompare(b.destinationName) ||
    b.visitedOn.localeCompare(a.visitedOn) ||
    a.id.localeCompare(b.id)
  );
}
export function formatVisitedCursor(place: VisitedPlaceEntity): string {
  const body: VisitedCursor = {
    countryCode: place.countryCode,
    destinationName: place.destinationName,
    id: place.id,
    visitedOn: place.visit?.visitedOn ?? '',
  };

  return Buffer.from(JSON.stringify(body)).toString('base64url');
}
export function parseVisitedCursor(cursor: string): null | VisitedCursor {
  try {
    const body = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as VisitedCursor;

    return [body.countryCode, body.destinationName, body.id, body.visitedOn].every(
      (value) => typeof value === 'string',
    )
      ? body
      : null;
  } catch {
    return null;
  }
}
