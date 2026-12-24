import {
  MarkNotAllowedReason,
  OccurrenceStateValue,
  ROUTINE_MARK_NAMESPACE,
  ROUTINE_MARK_WINDOW_DAYS,
  ROUTINE_SKIP_REASON_MAX,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineSkipReasonKey,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { addDays, LocalClock } from '@routine/domain/service/LocalDay';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { uuidV5 } from '@shared/infra/uuid';

// Spec 174 FR 4, 11-12: the dates a task accepts a mark for.
export function assertDate(input: {
  clock: LocalClock;
  dueDate: string;
  endDate: null | string;
  frequencyKind: RoutineFrequencyKind;
  isDue: boolean;
  startDate: string;
}): void {
  const { clock, dueDate, endDate, frequencyKind, isDue, startDate } = input;
  const window = markWindow(clock.today);
  const olderOnce = frequencyKind === RoutineFrequencyKind.ONCE && dueDate < window.from;
  const outOfWindow = dueDate > window.to || (dueDate < window.from && !olderOnce);
  const outOfTask = dueDate < startDate || (endDate !== null && dueDate > endDate);

  if (outOfWindow || outOfTask) {
    throw new RoutineError(
      RoutineErrorCode.MARK_DATE_OUT_OF_RANGE,
      'The date is outside the mark window',
    );
  }

  // TIMES_PER_WEEK has no fixed days: any day of its life holds a mark (decision 5 of the plan).
  const due = frequencyKind === RoutineFrequencyKind.TIMES_PER_WEEK ? true : isDue;

  if (!due) {
    throw new RoutineError(RoutineErrorCode.MARK_DATE_NOT_DUE, 'The task is not due on this date');
  }
}

// Spec 174 FR 16: personal routine, only the owner; family, an accepted member.
export function assertDoneBy(input: {
  doneById: string;
  memberIds: null | string[];
  ownerType: OwnerType;
  ownerUserId: string;
}): void {
  const { doneById, memberIds, ownerType, ownerUserId } = input;
  const allowed =
    ownerType === OwnerType.USER ? doneById === ownerUserId : (memberIds ?? []).includes(doneById);

  if (!allowed) {
    throw new RoutineError(RoutineErrorCode.MARK_DONE_BY_INVALID, 'The member cannot do this task');
  }
}

// The id of a mark is known before the write, so the history entry needs no extra read.
export function markId(taskId: string, dueDate: string): string {
  return uuidV5(`${taskId}:${dueDate}`, ROUTINE_MARK_NAMESPACE);
}
export function markWindow(today: string): { from: string; to: string } {
  return {
    from: addDays(today, -ROUTINE_MARK_WINDOW_DAYS),
    to: addDays(today, ROUTINE_MARK_WINDOW_DAYS),
  };
}

// FR 15: text trimmed, empty becomes null, more than 200 characters is refused.
export function normalizeSkip(
  key: RoutineSkipReasonKey | undefined,
  text: string | undefined,
): { key: null | RoutineSkipReasonKey; text: null | string } {
  const trimmed = (text ?? '').trim();

  if ([...trimmed].length > ROUTINE_SKIP_REASON_MAX) {
    throw new RoutineError(RoutineErrorCode.SKIP_REASON_TOO_LONG, 'The reason is too long');
  }

  return { key: key ?? null, text: trimmed === '' ? null : trimmed };
}

// Spec 179 FR 14: a date of a skip batch must be a due date of the task, unmarked, OVERDUE or MISSED and inside the mark window
// (a ONCE occurrence may be older). The first date that fails refuses the whole batch with its reason.
export function assertBatchDate(input: {
  clock: LocalClock;
  dueDate: string;
  endDate: null | string;
  frequencyKind: RoutineFrequencyKind;
  isDue: boolean;
  marked: boolean;
  startDate: string;
  state: OccurrenceStateValue;
}): void {
  const { clock, dueDate, endDate, frequencyKind, isDue, marked, startDate, state } = input;
  const window = markWindow(clock.today);
  const olderOnce = frequencyKind === RoutineFrequencyKind.ONCE && dueDate < window.from;
  const outOfTask = dueDate < startDate || (endDate !== null && dueDate > endDate);
  function reason(value: MarkNotAllowedReason): RoutineError {
    return new RoutineError(
      RoutineErrorCode.MARK_NOT_ALLOWED,
      `The date cannot be skipped: ${value}`,
      { dueDate, reason: value },
    );
  }

  if (frequencyKind === RoutineFrequencyKind.TIMES_PER_WEEK || outOfTask || !isDue) {
    throw reason(MarkNotAllowedReason.NOT_DUE);
  }

  if (marked) {
    throw reason(MarkNotAllowedReason.MARKED);
  }

  if (dueDate > window.to || (dueDate < window.from && !olderOnce)) {
    throw reason(MarkNotAllowedReason.OUT_OF_WINDOW);
  }

  if (state !== OccurrenceStateValue.OVERDUE && state !== OccurrenceStateValue.MISSED) {
    throw reason(MarkNotAllowedReason.NOT_OPEN);
  }
}
