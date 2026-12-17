// Spec 150 FR 5, 13, 15. Dates are ISO days; only items inside [startDate, endDate] count as scheduled.
interface Slot {
  day: string;
  placeId: null | string;
}

// Dates inside the trip where the place has an item, ascending and distinct.
export function scheduledOn(
  placeId: string,
  items: Slot[],
  startDate?: string,
  endDate?: string,
): string[] {
  if (startDate === undefined || endDate === undefined) {
    return [];
  }

  const days = items
    .filter((item) => item.placeId === placeId && item.day >= startDate && item.day <= endDate)
    .map((item) => item.day);

  return [...new Set(days)].sort();
}

// Places with no item on a date inside the trip.
export function toSchedulePlaceIds(
  places: { id: string }[],
  items: Slot[],
  startDate: string,
  endDate: string,
): string[] {
  if (startDate === undefined || endDate === undefined) {
    return places.map((place) => place.id);
  }

  const scheduled = new Set(
    items
      .filter((item) => item.placeId !== null && item.day >= startDate && item.day <= endDate)
      .map((item) => item.placeId),
  );

  return places.filter((place) => !scheduled.has(place.id)).map((place) => place.id);
}
