import {
  RecurrenceUnit,
  RoutineFrequencyKind,
  RoutineMarkStatus,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { AttachMark, FloatingCandidate } from '@routine/domain/service/FloatingSchedule';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

export function floatingFrequency(unit: RecurrenceUnit, interval: number): TaskFrequency {
  return unit === RecurrenceUnit.WEEK
    ? { interval, kind: RoutineFrequencyKind.INTERVAL, unit, weekdays: [] }
    : { interval, kind: RoutineFrequencyKind.INTERVAL, unit };
}
// A FROM_LAST_DONE task (not yet attached to marks).
export function doneMark(dueDate: string, doneOn = dueDate, closedSinceRotation = 0): AttachMark {
  return { closedSinceRotation, doneOn, dueDate, status: RoutineMarkStatus.DONE };
}
export function floatingTask(
  input: { frequency?: TaskFrequency } & Partial<FloatingCandidate> = {},
): FloatingCandidate {
  return {
    endDate: null,
    frequency: floatingFrequency(RecurrenceUnit.MONTH, 3),
    lastDoneBefore: null,
    scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
    startDate: '2026-08-12',
    ...input,
  };
}
export function skippedMark(dueDate: string): AttachMark {
  return { doneOn: dueDate, dueDate, status: RoutineMarkStatus.SKIPPED };
}
