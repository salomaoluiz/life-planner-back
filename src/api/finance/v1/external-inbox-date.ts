import { localMoment } from '@notification/domain/service/NotificationClock';

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;
// ISO date-time with an explicit zone (Z or ±HH:MM / ±HHMM); the local day in the user's time zone is what counts.
const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})$/;

// Spec 165 FR 25: `date` is optional. `YYYY-MM-DD` stays as sent; an ISO date-time becomes its local date in the
// user's time zone; absent means today there. Anything else is returned as-is so the use case answers
// DATE_OUT_OF_RANGE (one 422 code for every date problem).
export function resolveExternalInboxDate(
  value: unknown,
  timeZone: string,
  now: Date,
): string | undefined {
  if (value === undefined || value === null) {
    return localMoment(now, timeZone).date;
  }

  if (typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();

  if (CALENDAR_DATE.test(trimmed)) {
    return trimmed;
  }

  if (ISO_DATE_TIME.test(trimmed)) {
    const instant = new Date(trimmed);

    if (!Number.isNaN(instant.getTime())) {
      return localMoment(instant, timeZone).date;
    }
  }

  return trimmed;
}
