import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  OccurrenceStateValue,
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineErrorCode,
  RoutineFrequencyKind,
  SWAP_MESSAGE_MAX,
  SWAP_REQUEST_DAYS_AHEAD,
  SwapNotAllowedReason,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { addDays } from '@routine/domain/service/LocalDay';
import { hasOwner } from '@routine/domain/service/OccurrenceOwner';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';

export type DirectChangeInput = { marked: boolean } & Omit<SwapCheckInput, 'owner' | 'requesterId'>;
export type RequestCheckInput = {
  marked: boolean;
  openRequestOnOccurrence: boolean;
} & SwapCheckInput;
export interface SwapCheckInput {
  dueDate: string;
  // The owner of the occurrence after overrides (null when it has none).
  owner: null | string;
  requesterId: string;
  rotation: null | RoutineRotation;
  routineIsFamily: boolean;
  state: OccurrenceStateValue;
  task: Pick<
    RoutineTaskEntity,
    'assigneeIds' | 'assignmentMode' | 'endDate' | 'frequency' | 'id' | 'startDate'
  >;
  today: string;
}

function notAllowed(reason: SwapNotAllowedReason): RoutineError {
  return new RoutineError(RoutineErrorCode.SWAP_NOT_ALLOWED, `Not allowed: ${reason}`, { reason });
}
// The checks both flows share, in the order of spec 177 FR 2.
function assertShape(input: {
  rotation: null | RoutineRotation;
  routineIsFamily: boolean;
  task: SwapCheckInput['task'];
}): void {
  if (!input.routineIsFamily) {
    throw notAllowed(SwapNotAllowedReason.NOT_FAMILY);
  }

  if (input.task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    throw notAllowed(SwapNotAllowedReason.TIMES_PER_WEEK);
  }

  if (!hasOwner(input.task, input.rotation)) {
    throw notAllowed(SwapNotAllowedReason.ASSIGNMENT_MODE);
  }
}

// Spec 177 FR 2: can `requesterId` ask for this occurrence? Order: NOT_FAMILY, TIMES_PER_WEEK, ASSIGNMENT_MODE, OUT_OF_RANGE,
// NOT_OWNER, MARKED, OVERDUE, ALREADY_REQUESTED.
export function assertRequestable(input: RequestCheckInput): void {
  assertShape(input);

  if (
    input.dueDate < input.today ||
    input.dueDate > addDays(input.today, SWAP_REQUEST_DAYS_AHEAD)
  ) {
    throw notAllowed(SwapNotAllowedReason.OUT_OF_RANGE);
  }

  if (input.owner !== input.requesterId) {
    throw notAllowed(SwapNotAllowedReason.NOT_OWNER);
  }

  if (input.marked) {
    throw notAllowed(SwapNotAllowedReason.MARKED);
  }

  if (input.state !== OccurrenceStateValue.PENDING) {
    throw notAllowed(SwapNotAllowedReason.OVERDUE);
  }

  if (input.openRequestOnOccurrence) {
    throw notAllowed(SwapNotAllowedReason.ALREADY_REQUESTED);
  }
}
// Spec 177 FR 15: the same minus "requester is the owner" and "not in a request"; the window is `[today - 7, today + 14]` and an overdue date is fine.
export function assertDirectChange(input: DirectChangeInput): void {
  assertShape(input);

  if (
    input.dueDate < addDays(input.today, -ROUTINE_MARK_WINDOW_DAYS) ||
    input.dueDate > addDays(input.today, SWAP_REQUEST_DAYS_AHEAD)
  ) {
    throw notAllowed(SwapNotAllowedReason.OUT_OF_RANGE);
  }

  if (input.marked) {
    throw notAllowed(SwapNotAllowedReason.MARKED);
  }

  // Spec 179: a missed occurrence can only be marked or skipped, never handed to someone else.
  if (input.state === OccurrenceStateValue.MISSED) {
    throw notAllowed(SwapNotAllowedReason.MISSED);
  }
}
// The members that can accept: the target alone, or everyone but the requester for an open request.
export function eligibleRecipients(input: {
  memberIds: string[];
  requesterId: string;
  targetUserId: null | string;
}): string[] {
  const others = input.memberIds.filter((id) => id !== input.requesterId);

  return input.targetUserId === null ? others : others.filter((id) => id === input.targetUserId);
}
// Spec 177 FR 9: trimmed, empty is no note, more than 200 characters is refused.
export function normalizeMessage(message?: null | string): null | string {
  const text = (message ?? '').trim();

  if (text === '') {
    return null;
  }

  if (text.length > SWAP_MESSAGE_MAX) {
    throw new RoutineError(RoutineErrorCode.MESSAGE_TOO_LONG, 'The note is too long');
  }

  return text;
}
