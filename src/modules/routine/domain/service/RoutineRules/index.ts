import {
  ROUTINE_LIMITS,
  ROUTINE_MAX_DAY,
  ROUTINE_MIN_DAY,
  ROUTINE_TASK_WEIGHT,
  RoutineErrorCode,
  RoutineFrequencyKind,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Accent- and case-insensitive comparison key (the SQL side is `lower(immutable_unaccent(name))`).
export function nameKey(name: string): string {
  return normalizeName(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
export function normalizeName(name: string): string {
  return name.trim();
}

// FR 9: `startDate` inside 2000..2100, `endDate >= startDate`, no end date for ONCE.
export function assertDates(
  startDate: string,
  endDate: null | string,
  kind: RoutineFrequencyKind,
): void {
  const outOfRange = startDate < ROUTINE_MIN_DAY || startDate > ROUTINE_MAX_DAY;
  const endBeforeStart = endDate !== null && endDate < startDate;
  const onceWithEnd = kind === RoutineFrequencyKind.ONCE && endDate !== null;

  if (outOfRange || endBeforeStart || onceWithEnd) {
    throw new RoutineError(RoutineErrorCode.TASK_DATES_INVALID, 'The task dates are not valid');
  }
}

// Bit 0 = Monday ... bit 6 = Sunday (the column `routine_tasks.weekdays`).
export function maskToWeekdays(mask: number): number[] {
  return [1, 2, 3, 4, 5, 6, 7].filter((day) => (mask & (1 << (day - 1))) !== 0);
}
export function weekdaysToMask(weekdays: number[]): number {
  return weekdays.reduce((mask, day) => mask | (1 << (day - 1)), 0);
}

// FR 12-13: the assignee ids to store. Personal: none (the owner is implicit). Family: distinct accepted members.
export function assertAssigneesForOwner(params: {
  assigneeIds: string[];
  memberIds: string[];
  ownerType: OwnerType;
  ownerUserId: string;
}): string[] {
  const { assigneeIds, memberIds, ownerType, ownerUserId } = params;

  if (ownerType === OwnerType.USER) {
    const allowed = assigneeIds.every((id) => id === ownerUserId);

    if (!allowed || assigneeIds.length > 1) {
      throw new RoutineError(
        RoutineErrorCode.ASSIGNEE_NOT_ALLOWED,
        'A personal task has no assignees',
      );
    }

    return [];
  }

  if (new Set(assigneeIds).size !== assigneeIds.length) {
    throw new RoutineError(RoutineErrorCode.ASSIGNEE_DUPLICATED, 'Assignees must be distinct');
  }

  if (
    assigneeIds.length > ROUTINE_LIMITS.assignees ||
    assigneeIds.some((id) => !memberIds.includes(id))
  ) {
    throw new RoutineError(
      RoutineErrorCode.ASSIGNEE_NOT_MEMBER,
      'Every assignee must be an accepted member of the family',
    );
  }

  return assigneeIds;
}

// Spec 176: a family weight is an integer 1-5; a personal task keeps the default (checked after the range).
export function assertWeight(input: {
  current?: number;
  ownerType: OwnerType;
  weight: number | undefined;
}): number | undefined {
  const { current, ownerType, weight } = input;

  if (weight === undefined) {
    return undefined;
  }

  if (
    !Number.isInteger(weight) ||
    weight < ROUTINE_TASK_WEIGHT.MIN ||
    weight > ROUTINE_TASK_WEIGHT.MAX
  ) {
    throw new RoutineError(
      RoutineErrorCode.WEIGHT_INVALID,
      'The weight must be an integer from 1 to 5',
    );
  }

  if (ownerType === OwnerType.USER && weight !== (current ?? ROUTINE_TASK_WEIGHT.DEFAULT)) {
    throw new RoutineError(RoutineErrorCode.WEIGHT_NOT_ALLOWED, 'A personal task has no weight');
  }

  return weight;
}
