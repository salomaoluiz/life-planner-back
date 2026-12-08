import { MAX_ITEMS_PER_DAY, MAX_ITEMS_PER_TRIP, TripItineraryItemKind } from '@travel/domain/enum';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime(value: string): boolean {
  return TIME.test(value);
}

// Spec 150 FR 4: end needs a start and must be later; both are 24 h `HH:mm`.
export function isTimeRangeValid(start: null | string, end: null | string): boolean {
  if (start !== null && !isTime(start)) {
    return false;
  }
  if (end === null) {
    return true;
  }

  return start !== null && isTime(end) && end > start;
}

// FR 4: PLACE has a place and no title, NOTE a title and no place.
export function isKindConsistent(item: {
  kind: TripItineraryItemKind;
  placeId: null | string;
  title: null | string;
}): boolean {
  return item.kind === TripItineraryItemKind.PLACE
    ? item.placeId !== null && item.title === null
    : item.title !== null && item.placeId === null;
}

// FR 8: a new item or a move targets a day inside the trip dates.
export function isDayFull(itemsInDay: number): boolean {
  return itemsInDay >= MAX_ITEMS_PER_DAY;
}
export function isDayInRange(day: string, startDate: string, endDate: string): boolean {
  return day >= startDate && day <= endDate;
}
export function isTripFull(itemsInTrip: number): boolean {
  return itemsInTrip >= MAX_ITEMS_PER_TRIP;
}

// FR 2: both empty means the settings row is deleted.
export function isDayEmpty(settings: {
  destinationId: null | string;
  title: null | string;
}): boolean {
  return settings.destinationId === null && settings.title === null;
}
