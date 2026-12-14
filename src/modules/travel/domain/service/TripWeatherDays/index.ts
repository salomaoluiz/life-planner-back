import {
  TripStatus,
  WEATHER_FORECAST_DAYS,
  WEATHER_MAX_DAYS,
  WeatherCityMode,
} from '@travel/domain/enum';

const DAY_MS = 86_400_000;

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

// Spec 158 FR 12: the days a trip shows, from max(today, start) to the end date, at most 90. A finished, cancelled or
// ended trip shows none. `today` is the reference day of the trip (each day is checked against its own city later).
export function weatherDatesOf(
  trip: { endDate: string; startDate: string; status: TripStatus },
  today: string,
): { dates: string[]; truncated: boolean } {
  if (
    trip.status === TripStatus.DONE ||
    trip.status === TripStatus.CANCELLED ||
    today > trip.endDate
  ) {
    return { dates: [], truncated: false };
  }

  const dates: string[] = [];
  let date = today > trip.startDate ? today : trip.startDate;

  while (date <= trip.endDate && dates.length < WEATHER_MAX_DAYS) {
    dates.push(date);
    date = addDays(date, 1);
  }

  return { dates, truncated: date <= trip.endDate };
}

// FR 12: FORECAST up to today + 15 (the provider's 16-day window, today included), TYPICAL after, PAST before today.
export function dayKindOf(date: string, today: string): 'FORECAST' | 'PAST' | 'TYPICAL' {
  if (date < today) {
    return 'PAST';
  }

  return date <= addDays(today, WEATHER_FORECAST_DAYS - 1) ? 'FORECAST' : 'TYPICAL';
}

// Date the real forecast covers a day: 16 days before it (spec 158 FR 22).
export interface CityContext {
  destinations: { id: string }[];
  // Itinerary day date → destination id (150).
  itineraryCities: Map<string, string>;
  selectedId?: string;
}

export function forecastFromOf(date: string): string {
  return addDays(date, -(WEATHER_FORECAST_DAYS - 1));
}

// FR 9: the destination of a day: the selected one, else the itinerary city of the day, else the only destination, else
// the first one (position order).
export function cityFor(date: string, context: CityContext): null | string {
  if (context.selectedId) {
    return context.selectedId;
  }

  return context.itineraryCities.get(date) ?? context.destinations[0]?.id ?? null;
}

// FR 10: which rule drives the days.
export function cityModeOf(context: CityContext): WeatherCityMode {
  if (context.selectedId) {
    return WeatherCityMode.DESTINATION;
  }
  if (context.itineraryCities.size > 0) {
    return WeatherCityMode.ITINERARY;
  }

  return context.destinations.length === 1 ? WeatherCityMode.SINGLE : WeatherCityMode.DESTINATION;
}
