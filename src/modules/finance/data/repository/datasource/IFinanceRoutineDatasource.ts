import { OwnerType } from '@db/client';

export interface IFinanceRoutineDatasource {
  countRows(routineId: string): Promise<{ count: number; task_id: null | string }[]>;
  findGroups(refs: RoutineLinkRefs[]): Promise<RoutineGroupRecord[]>;
  findRowById(routineId: string, rowId: string): Promise<null | RoutineRowRecord>;
  linkGroups(
    routineId: string,
    taskId: null | string,
    refs: RoutineLinkRefs[],
  ): Promise<{ linked: number; moved: number }>;
  unlinkRow(routineId: string, rowId: string, scope: string): Promise<void>;
  unlinkUserFromFamilyRoutines(userId: string, familyId: string): Promise<number>;
  updateRowTask(
    routineId: string,
    rowId: string,
    taskId: null | string,
    scope: string,
  ): Promise<number>;
}
export interface RoutineGroupRecord {
  external_lock: boolean;
  group_id: string;
  group_type: string;
  // Spec 188: a series a routine task drives.
  managed: boolean;
  owner: OwnerType;
  owner_id: string;
  routine_id: null | string;
  routine_name: null | string;
  stock_purchase: boolean;
  system_row: boolean;
  transfer: boolean;
}
export interface RoutineLinkRefs {
  group_id: string;
  group_type: string;
}
export interface RoutineRowRecord {
  id: string;
  installment_number: null | number;
  installment_plan_id: null | string;
  occurrence_number: null | number;
  owner: OwnerType;
  owner_id: string;
  recurrence_id: null | string;
  routine_id: string;
  routine_task_id: null | string;
  split_id: null | string;
}
