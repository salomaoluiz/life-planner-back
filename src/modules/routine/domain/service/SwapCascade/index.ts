import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { RoutineFrequencyKind, SWAP_REQUEST_DAYS_AHEAD } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import { hasOwner, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { dueDatesBetween, isDueOn } from '@routine/domain/service/RoutineSchedule';

type EditedTask = Pick<
  RoutineTaskEntity,
  | 'assigneeIds'
  | 'assignmentMode'
  | 'endDate'
  | 'frequency'
  | 'id'
  | 'rotation'
  | 'scheduleMode'
  | 'startDate'
>;

// Who owns each due date of the next 14 days (computed, no overrides): the observable result of a rotation.
function turns(task: EditedTask, today: string): string {
  const dates = dueDatesBetween(task, today, addDays(today, SWAP_REQUEST_DAYS_AHEAD));
  const none = new Map<string, { userId: string }>();

  return JSON.stringify(dates.map((date) => [date, ownerOn(task, task.rotation, none, date)]));
}

// Spec 177 FR 16: an edit that changes the assignees, the mode (spec 185: also how the dates are counted), the rotation (unit, members, order, start), the frequency or
// the start date. A rotation sent again with the same people, order and turns is no change.
export function ownershipChanged(before: EditedTask, after: EditedTask, today: string): boolean {
  if (
    before.assignmentMode !== after.assignmentMode ||
    before.scheduleMode !== after.scheduleMode ||
    before.startDate !== after.startDate ||
    JSON.stringify(before.frequency) !== JSON.stringify(after.frequency) ||
    JSON.stringify([...before.assigneeIds].sort()) !== JSON.stringify([...after.assigneeIds].sort())
  ) {
    return true;
  }

  if (before.rotation === null && after.rotation === null) {
    return false;
  }

  if (
    before.rotation === null ||
    after.rotation === null ||
    before.rotation.unit !== after.rotation.unit ||
    JSON.stringify(before.rotation.memberIds) !== JSON.stringify(after.rotation.memberIds)
  ) {
    return true;
  }

  return turns(before, today) !== turns(after, today);
}
// Spec 177 FR 16: an override stays when the date is still due, the task still has an owner and its user is still a member.
export function overrideStillValid(
  task: EditedTask,
  override: RoutineTurnOverride,
  memberIds: string[],
): boolean {
  return (
    task.frequency.kind !== RoutineFrequencyKind.TIMES_PER_WEEK &&
    isDueOn(task, override.dueDate) &&
    hasOwner(task, task.rotation) &&
    memberIds.includes(override.userId)
  );
}
