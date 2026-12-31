import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { RoutineGroupRef, RoutineUnlinkScope } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// The routine the API service already authorized (readable, writable, task checked by routine's
// AssertRoutineLinkableUseCase). Finance never reads the routine tables.
export interface CountRoutineRowsInput {
  routineId: string;
}
export interface FindRoutineLinkCandidatesInput extends RoutineLinkBaseInput {
  cursor?: string;
  from?: string;
  q?: string;
  // The requester's calendar day (time zone applied by the caller).
  to?: string;
  today: string;
}
export interface FindRoutineRowsInput extends RoutineLinkBaseInput {
  cursor?: string;
  // YYYY-MM; the caller validated the range (400 for a future month).
  month: string;
  // Owners whose rows the requester opens; defaults to `accessibleOwners`.
  readable?: OwnerAccess[];
  today: string;
}
export interface GetRoutineExpenseTotalsInput {
  // YYYY-MM of the requester's today.
  currentMonth: string;
  month: string;
  routineId: string;
  today: string;
}
export interface LinkRowsToRoutineInput extends RoutineLinkBaseInput {
  items: RoutineGroupRef[];
  taskId: null | string;
}
export interface RoutineLinkBaseInput {
  accessibleOwners: OwnerAccess[];
  actorUserId: string;
  routine: RoutineLinkRoutineInput;
}
export interface RoutineLinkRoutineInput {
  archived: boolean;
  id: string;
  ownerId: string;
  ownerType: OwnerType;
}
export interface UnlinkRowsFromRoutineInput extends RoutineLinkBaseInput {
  rowId: string;
  scope?: RoutineUnlinkScope;
}
export interface UnlinkUserRowsFromFamilyRoutinesInput {
  familyId: string;
  userId: string;
}
export interface UpdateRoutineRowsTaskInput extends UnlinkRowsFromRoutineInput {
  taskId: null | string;
}
