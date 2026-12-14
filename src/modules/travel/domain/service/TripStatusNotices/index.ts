import { TripStatus } from '@travel/domain/enum';
import { addDays } from '@travel/domain/service/TripChecklistDue';

// Spec 157 FR 15: "starts today: Start" on the start date while PLANNING, "ended yesterday: Complete" the day after the end
// while IN_PROGRESS. The server never changes the status.
export function statusNotice(
  trip: { endDate: string; startDate: string; status: TripStatus },
  today: string,
): 'END' | 'START' | null {
  if (trip.status === TripStatus.PLANNING && trip.startDate === today) {
    return 'START';
  }
  if (trip.status === TripStatus.IN_PROGRESS && addDays(trip.endDate, 1) === today) {
    return 'END';
  }

  return null;
}
