import {
  ROTATION_MAX_MEMBERS,
  ROTATION_MIN_MEMBERS,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { LocalClock } from '@routine/domain/service/LocalDay';
import { turnOn } from '@routine/domain/service/RotationTurn';
import {
  firstDueOnOrAfter,
  openDateOf,
  ScheduledTask,
} from '@routine/domain/service/RoutineSchedule';
import { RoutineRotation } from '@routine/domain/value-object/RoutineRotation';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export type RotationOutcome =
  | {
      anchorDate: string;
      anchorPosition: number;
      kind: 'ROTATION';
      memberIds: string[];
      startMemberId: string;
      unit: RoutineRotationUnit;
    }
  | { kind: 'NONE' }
  | { kind: 'SINGLE'; userId: string }
  | { kind: 'UNCHANGED' };

function fail(code: RoutineErrorCode, message: string): RoutineError {
  return new RoutineError(code, message);
}
function laterOf(a: string, b: string): string {
  return a > b ? a : b;
}

// FR 5-8: the rotation of a task write, in the order of the contract; returns the index of the start member.
export function assertValid(input: {
  familyMemberIds: string[];
  // Spec 185: the task counts from the last time done (a rotation by week or month has no fixed periods then).
  floating?: boolean;
  frequencyKind: RoutineFrequencyKind;
  hasAssignees: boolean;
  ownerType: OwnerType;
  rotation: { memberIds: string[]; startMemberId?: string; unit: RoutineRotationUnit };
}): { startPosition: number } {
  const { familyMemberIds, floating, frequencyKind, hasAssignees, ownerType, rotation } = input;
  const { memberIds, startMemberId, unit } = rotation;

  if (ownerType !== OwnerType.FAMILY || frequencyKind === RoutineFrequencyKind.ONCE) {
    throw fail(
      RoutineErrorCode.ROTATION_NOT_ALLOWED,
      'A rotation needs a family task that repeats',
    );
  }

  if (hasAssignees) {
    throw fail(RoutineErrorCode.ROTATION_WITH_ASSIGNEES, 'A rotation task has no assignee list');
  }

  if (frequencyKind === RoutineFrequencyKind.TIMES_PER_WEEK && unit !== RoutineRotationUnit.WEEK) {
    throw fail(RoutineErrorCode.ROTATION_UNIT_INVALID, 'A weekly target rotates each week');
  }

  if (floating === true && unit !== RoutineRotationUnit.OCCURRENCE) {
    throw fail(
      RoutineErrorCode.ROTATION_UNIT_NOT_ALLOWED,
      'A task counting from the last time done rotates each occurrence',
    );
  }

  if (memberIds.length < ROTATION_MIN_MEMBERS || memberIds.length > ROTATION_MAX_MEMBERS) {
    throw fail(RoutineErrorCode.ROTATION_MEMBERS_COUNT, 'A rotation has 2 to 20 members');
  }

  if (new Set(memberIds).size !== memberIds.length) {
    throw fail(RoutineErrorCode.ROTATION_MEMBER_DUPLICATED, 'A member is repeated');
  }

  if (!memberIds.every((id) => familyMemberIds.includes(id))) {
    throw fail(RoutineErrorCode.ROTATION_MEMBER_NOT_MEMBER, 'Every member must be in the family');
  }

  const startPosition = startMemberId === undefined ? 0 : memberIds.indexOf(startMemberId);

  if (startPosition < 0) {
    throw fail(RoutineErrorCode.ROTATION_START_INVALID, 'The start member is not in the rotation');
  }

  return { startPosition };
}

// FR 9-10: the first due day on or after max(startDate, today); startDate when nothing is due any more.
export function anchorFor(input: {
  clock: Pick<LocalClock, 'today'>;
  startPosition: number;
  task: ScheduledTask;
}): { anchorDate: string; anchorPosition: number } {
  const { clock, startPosition, task } = input;
  const from = laterOf(task.startDate, clock.today);

  if (task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK) {
    return { anchorDate: from, anchorPosition: startPosition };
  }

  // Spec 185: a task counting from the last time done starts its rotation on the open date.
  return {
    anchorDate:
      (task.floating ? openDateOf(task) : firstDueOnOrAfter(task, from)) ?? task.startDate,
    anchorPosition: startPosition,
  };
}
// FR 10: an edit re-anchors only when the rotation, the frequency or the start date changed.
export function shouldReanchor(input: {
  frequencyChanged: boolean;
  rotationSent: boolean;
  startDateChanged: boolean;
}): boolean {
  return input.frequencyChanged || input.rotationSent || input.startDateChanged;
}
// Decision 7: the person who has `anchorDate` under the OLD settings (so a frequency-only edit never changes who is next).
export function currentStart(
  task: { rotation: null | RoutineRotation } & ScheduledTask,
  anchorDate: string,
): null | string {
  if (task.rotation === null) {
    return null;
  }

  const direct = turnOn(task, task.rotation, anchorDate);

  if (direct !== null) {
    return direct;
  }

  const next = firstDueOnOrAfter(task, anchorDate);

  return next === null ? null : turnOn(task, task.rotation, next);
}

// FR 14: a member leaves; whoever has the first due day >= today keeps it, and the leaver's turn passes to the next in the order.
export function afterMemberLeaves(input: {
  clock: Pick<LocalClock, 'today'>;
  task: { rotation: null | RoutineRotation } & ScheduledTask;
  userId: string;
}): RotationOutcome {
  const { clock, task, userId } = input;
  const rotation = task.rotation;

  if (rotation === null || !rotation.memberIds.includes(userId)) {
    return { kind: 'UNCHANGED' };
  }

  const remaining = rotation.memberIds.filter((id) => id !== userId);

  if (remaining.length === 0) {
    return { kind: 'NONE' };
  }

  if (remaining.length === 1) {
    return { kind: 'SINGLE', userId: remaining[0] };
  }

  const from = laterOf(task.startDate, clock.today);
  const date =
    task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK
      ? from
      : firstDueOnOrAfter(task, from);
  const holder =
    date === null
      ? rotation.memberIds[rotation.anchorPosition]
      : (turnOn(task, rotation, date) ?? rotation.memberIds[rotation.anchorPosition]);
  const holderIndex = rotation.memberIds.indexOf(holder);
  const startMemberId =
    holder === userId ? rotation.memberIds[(holderIndex + 1) % rotation.memberIds.length] : holder;

  return {
    anchorDate: date ?? rotation.anchorDate,
    anchorPosition: remaining.indexOf(startMemberId),
    kind: 'ROTATION',
    memberIds: remaining,
    startMemberId,
    unit: rotation.unit,
  };
}
