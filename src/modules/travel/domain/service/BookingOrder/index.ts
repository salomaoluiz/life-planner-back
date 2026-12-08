import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import { TripBookingStatus } from '@travel/domain/enum';

type Sortable = Pick<TripBookingEntity, 'id' | 'startDate' | 'startTime'>;

// Spec 151 FR 21: chronological by start date and time (untimed after timed on the same date), id as tie-break.
export function sortBookings<T extends Sortable>(bookings: T[]): T[] {
  return [...bookings].sort((a, b) => {
    if (a.startDate !== b.startDate) {
      return a.startDate.localeCompare(b.startDate);
    }
    if (a.startTime !== b.startTime) {
      if (a.startTime === null) {
        return 1;
      }
      if (b.startTime === null) {
        return -1;
      }

      return a.startTime.localeCompare(b.startTime);
    }

    return a.id.localeCompare(b.id);
  });
}

// FR 20: preview cards of the trip detail. PLANNING and CANCELLED trips: TO_BOOK first, then the next by start;
// IN_PROGRESS: the next by start from today (today's first); DONE: none.
export function previewBookings<T extends { status: TripBookingStatus } & Sortable>(
  bookings: T[],
  tripStatus: string,
  today: string,
  limit: number,
): T[] {
  const sorted = sortBookings(bookings);

  if (tripStatus === 'DONE') {
    return [];
  }
  if (tripStatus === 'IN_PROGRESS') {
    return sorted
      .filter((item) => item.status !== TripBookingStatus.CANCELLED)
      .filter((item) => item.startDate >= today)
      .slice(0, limit);
  }

  const toBook = sorted.filter((item) => item.status === TripBookingStatus.TO_BOOK);
  const rest = sorted.filter((item) => item.status !== TripBookingStatus.TO_BOOK);

  return [...toBook, ...rest].slice(0, limit);
}
