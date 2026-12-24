import { RoutineAssignmentMode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 181 (and 174 FR 22, 175 FR 19, 177 FR 1): the "Only mine" predicate, shared by the Home card and the clients so Today
// and the card never disagree. An occurrence with an owner is mine when the owner is the viewer; without one it is mine when
// the routine is personal, or the task is not a rotation and has no assignee or the viewer is among them.
export interface MineOccurrence {
  ownerUserId: null | string;
  task: {
    assigneeIds: string[];
    assignmentMode: RoutineAssignmentMode;
    routine: { ownerType: OwnerType };
  };
}

export function isMine(occurrence: MineOccurrence, viewerId: string): boolean {
  const { ownerUserId, task } = occurrence;

  if (task.routine.ownerType === OwnerType.USER) {
    return true;
  }

  if (ownerUserId !== null) {
    return ownerUserId === viewerId;
  }

  if (task.assignmentMode === RoutineAssignmentMode.ROTATION) {
    return false;
  }

  return task.assigneeIds.length === 0 || task.assigneeIds.includes(viewerId);
}
