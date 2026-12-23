import { PERIOD_END_MINUTES, RoutineSwapStatus, RoutineTimeKind } from '@routine/domain/enum';
import { localInstant } from '@routine/domain/service/LocalDay';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

const DAY_MINUTES = 1440;

function timeMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);

  return hours * 60 + minutes;
}

// Spec 177 FR 10: the moment the occurrence becomes overdue in the requester's zone (174 FR 18): EXACT its time, PERIOD the
// period end (evening = next day 00:00), ANY the next day 00:00.
export function expiresAt(input: { dueDate: string; time: TaskTimeOfDay; timeZone: string }): Date {
  const { dueDate, time, timeZone } = input;

  switch (time.kind) {
    case RoutineTimeKind.EXACT:
      return localInstant(dueDate, timeMinutes(time.time), timeZone);
    case RoutineTimeKind.PERIOD:
      return localInstant(dueDate, PERIOD_END_MINUTES[time.period], timeZone);
    default:
      return localInstant(dueDate, DAY_MINUTES, timeZone);
  }
}
// A SWAP expires with the earlier of its two occurrences.
export function earliest(a: Date, b: Date): Date {
  return a.getTime() <= b.getTime() ? a : b;
}
// Read side: an OPEN request whose `expiresAt` is not after `now` reads as EXPIRED; the stored column is only updated lazily.
export function effectiveStatus(
  request: { expiresAt: Date; status: RoutineSwapStatus },
  now: Date,
): RoutineSwapStatus {
  return request.status === RoutineSwapStatus.OPEN && request.expiresAt.getTime() <= now.getTime()
    ? RoutineSwapStatus.EXPIRED
    : request.status;
}
