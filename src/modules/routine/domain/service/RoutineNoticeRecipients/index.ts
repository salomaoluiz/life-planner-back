import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineAssignmentMode } from '@routine/domain/enum';
import { computedOwnerOn, ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 180 FR 3: how the occurrence belongs to each recipient (the copy says "your turn", "anyone can do it", "you and X").
export interface Recipients {
  // The owner of the date (override, rotation turn, single assignee; the routine owner of a personal routine).
  ownerUserId: null | string;
  userIds: string[];
  whose: Whose;
}
export type Whose = 'ANY_MEMBER' | 'MINE' | 'PERSONAL' | 'SEVERAL';

// Spec 180 FR 3: personal -> the owner; family task with an owner for the date -> that member only (when still a member);
// several assignees -> each assignee still a member; no assignee and no rotation -> every accepted member.
export function recipientsOf(input: {
  dueDate: string;
  memberIds: ReadonlySet<string>;
  overrides: ReadonlyMap<string, { userId: string }>;
  task: DayTask;
}): Recipients {
  const { dueDate, memberIds, overrides, task } = input;

  if (task.routine.ownerType === OwnerType.USER) {
    return {
      ownerUserId: task.routine.ownerId,
      userIds: [task.routine.ownerId],
      whose: 'PERSONAL',
    };
  }

  const rotation = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;
  const owner = ownerOn(task, rotation, overrides, dueDate);

  if (owner !== null) {
    return {
      ownerUserId: owner,
      userIds: memberIds.has(owner) ? [owner] : [],
      whose: 'MINE',
    };
  }

  if (task.assignmentMode === RoutineAssignmentMode.ASSIGNEES && task.assigneeIds.length > 1) {
    return {
      ownerUserId: null,
      userIds: task.assigneeIds.filter((id) => memberIds.has(id)),
      whose: 'SEVERAL',
    };
  }

  return { ownerUserId: null, userIds: [...memberIds], whose: 'ANY_MEMBER' };
}

// The occurrence was moved away from `userId` by a per-date override: the computed owner is the user and the override
// owner is someone else (spec 180 FR 18 "SWAPPED_AWAY").
export function swappedAway(input: {
  dueDate: string;
  overrides: ReadonlyMap<string, { userId: string }>;
  task: DayTask;
  userId: string;
}): { takenById: string } | null {
  const { dueDate, overrides, task, userId } = input;
  const override = overrides.get(ownerKey(task.id, dueDate));

  if (!override || override.userId === userId) {
    return null;
  }

  const rotation = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;

  return computedOwnerOn(task, rotation, dueDate) === userId
    ? { takenById: override.userId }
    : null;
}
