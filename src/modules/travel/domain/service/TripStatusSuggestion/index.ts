import { TripStatus } from '@travel/domain/enum';

// Spec 143 FR 7: the status the app suggests from the dates; the server never applies it. `today` is the user's local
// day sent by the client. ISO days compare as strings.
export function suggestTripStatus(params: {
  endDate?: string;
  startDate?: string;
  status: TripStatus;
  today: string;
}): TripStatus | undefined {
  const { endDate, startDate, status, today } = params;

  if (status === TripStatus.IDEA || startDate === undefined || endDate === undefined) {
    return undefined;
  }

  if (status === TripStatus.PLANNING) {
    if (today > endDate) {
      return TripStatus.DONE;
    }

    return today >= startDate ? TripStatus.IN_PROGRESS : undefined;
  }

  if (status === TripStatus.IN_PROGRESS && today > endDate) {
    return TripStatus.DONE;
  }

  return undefined;
}
