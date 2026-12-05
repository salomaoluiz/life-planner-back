import { TripDayReason, TripStatus } from '@travel/domain/enum';

// Spec 147 FR 1: the day panel exists only while the trip is IN_PROGRESS and today is inside its dates.
export type DayWindow =
  | { available: false; reason: TripDayReason }
  | { available: true; dayNumber: number; daysLeft: number; totalDays: number };

const DAY_MS = 86_400_000;

export function dayWindowOf(
  trip: { endDate: string; startDate: string; status: TripStatus },
  today: string,
): DayWindow {
  if (trip.status !== TripStatus.IN_PROGRESS) {
    return { available: false, reason: TripDayReason.NOT_IN_PROGRESS };
  }
  if (today < trip.startDate) {
    return { available: false, reason: TripDayReason.BEFORE_START };
  }
  if (today > trip.endDate) {
    return { available: false, reason: TripDayReason.AFTER_END };
  }

  return {
    available: true,
    dayNumber: daysBetween(trip.startDate, today) + 1,
    daysLeft: daysBetween(today, trip.endDate) + 1,
    totalDays: tripDaysOf(trip.startDate, trip.endDate),
  };
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

// Inclusive count of days of the trip.
export function tripDaysOf(startDate: string, endDate: string): number {
  return daysBetween(startDate, endDate) + 1;
}
