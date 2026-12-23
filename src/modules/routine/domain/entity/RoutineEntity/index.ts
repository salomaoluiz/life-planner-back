import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface RoutineEntity {
  archivedAt: Date | null;
  color: string;
  createdAt: Date;
  creatorId: null | string;
  description: null | string;
  icon: string;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
  updatedAt: Date;
}
// What the list and the detail show next to the routine itself.
export interface RoutineCounts {
  active: number;
  archived: number;
}
export interface RoutineSummaryData {
  assigneeIds: string[];
  taskCount: number;
  taskPreview: string[];
}
export interface RoutineSummaryView extends RoutineEntity, RoutineSummaryData {
  readOnly: boolean;
}

export function isRoutineArchived(routine: Pick<RoutineEntity, 'archivedAt'>): boolean {
  return routine.archivedAt !== null;
}

// FR 21: a family routine shows the union of its task assignees; a personal one none.
export function toSummaryView(
  routine: RoutineEntity,
  data: RoutineSummaryData,
  accessibleOwners: OwnerAccess[],
): RoutineSummaryView {
  const readOnly = accessibleOwners.some(
    (access) =>
      access.owner === routine.owner &&
      access.ownerId === routine.ownerId &&
      access.archived === true,
  );

  return {
    ...routine,
    ...data,
    assigneeIds: routine.owner === OwnerType.FAMILY ? data.assigneeIds : [],
    readOnly,
  };
}
