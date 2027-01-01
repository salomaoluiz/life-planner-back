import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 187: the four tables a routine can be linked to. A group moves as a whole.
export enum RoutineGroupType {
  INSTALLMENT_PLAN = 'INSTALLMENT_PLAN',
  RECURRENCE = 'RECURRENCE',
  SINGLE = 'SINGLE',
  SPLIT = 'SPLIT',
}
export enum RoutineLinkRefusal {
  EXTERNALLY_LOCKED = 'EXTERNALLY_LOCKED',
  // Spec 188: a series a routine task drives.
  MANAGED_BY_ROUTINE = 'MANAGED_BY_ROUTINE',
  OWNER_NOT_ALLOWED = 'OWNER_NOT_ALLOWED',
  STOCK_PURCHASE = 'STOCK_PURCHASE',
  SYSTEM_ROW = 'SYSTEM_ROW',
  TRANSFER = 'TRANSFER',
}
export enum RoutineUnlinkScope {
  ALL = 'ALL',
  ONLY_THIS = 'ONLY_THIS',
  THIS_AND_NEXT = 'THIS_AND_NEXT',
}

export interface RoutineGroupRef {
  groupId: string;
  groupType: RoutineGroupType;
}
// What the link rules need to know about one group (read before writing).
export interface RoutineGroupInfo extends RoutineGroupRef {
  externallyLocked: boolean;
  // Spec 188: a series a routine task drives (never linked or re-tasked from the 187 flows).
  managed?: boolean;
  owner: OwnerType;
  ownerId: string;
  // The routine the group already belongs to (linking moves it) and its name.
  routineId: null | string;
  routineName?: string;
  stockPurchase: boolean;
  // A system row that finance flows own (invoice payment, adjustment...); a split adjustment travels with its split.
  systemRow: boolean;
  transfer: boolean;
}
export interface RoutineLinkCandidate {
  categoryId?: string;
  currency: string;
  // Only when the requester can read the routine the group is linked to now.
  currentRoutine?: { id: string; name: string };
  date: string;
  description: string;
  frequency?: { interval: number; unit: string };
  groupId: string;
  groupType: RoutineGroupType;
  installmentCount?: number;
  kind: 'EXPENSE' | 'INCOME';
  owner: OwnerType;
  ownerId: string;
  projected?: boolean;
  sourceName?: string;
  value: number;
}
// One row of the month list, as stored (the use case adds planned, canOpen and canRemove).
export interface RoutineExpenseRow {
  categoryId: null | string;
  currency: string;
  date: string;
  description: string;
  groupId: string;
  groupType: RoutineGroupType;
  id: string;
  installment?: { count: number; number: number };
  isCardRow: boolean;
  kind: 'EXPENSE' | 'INCOME';
  occurrence?: { number: number };
  owner: OwnerType;
  ownerId: string;
  paid: boolean;
  projected: boolean;
  sourceName?: string;
  taskId: null | string;
  value: number;
}
// What the month list returns per row: the stored row plus the flags the caller shows.
export interface RoutineExpenseItem extends Omit<RoutineExpenseRow, 'sourceName'> {
  canOpen: boolean;
  canRemove: boolean;
  // The member who paid, only for a personal row (the API resolves the name; never the e-mail).
  payerId?: string;
  personal: boolean;
  planned: boolean;
  // Dropped when the requester cannot open the row.
  sourceName?: string;
}
// One stored row linked to a routine, as unlink and task change read it.
export interface RoutineRow {
  id: string;
  installmentNumber: null | number;
  installmentPlanId: null | string;
  occurrenceNumber: null | number;
  owner: OwnerType;
  ownerId: string;
  recurrenceId: null | string;
  routineId: string;
  routineTaskId: null | string;
  splitId: null | string;
}
// Grouped totals the pure composer reads (one bucket per month, task and class).
export interface RoutineForeignRow {
  currency: string;
  date: string;
  happened: boolean;
  month: string;
  planned: boolean;
  signed: number;
  taskId: null | string;
}
export interface RoutineTotalsBucket {
  count: number;
  // Paid account row, or a card row that is not projected.
  happened: boolean;
  month: string;
  // Expense positive, income negative, BRL cents.
  signed: number;
  taskId: null | string;
}
