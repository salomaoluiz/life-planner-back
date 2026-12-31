import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  RoutineExpenseRow,
  RoutineForeignRow,
  RoutineGroupInfo,
  RoutineGroupRef,
  RoutineLinkCandidate,
  RoutineRow,
  RoutineTotalsBucket,
  RoutineUnlinkScope,
} from '@finance/domain/entity/RoutineLink';

export interface FindRoutineCandidatesParams {
  cursor?: string;
  from: string;
  limit: number;
  // The owners whose rows the routine may take (spec 187 section 4).
  owners: OwnerAccess[];
  q?: string;
  // The owners whose routines the requester reads: only those routine names are returned.
  readableOwners: OwnerAccess[];
  routineId: string;
  to: string;
}
export interface FindRoutineRowsPageParams {
  cursor?: string;
  // `limit + 1` rows are read.
  limit: number;
  // YYYY-MM
  month: string;
  routineId: string;
}
export interface FindRoutineSuggestionsParams {
  from: string;
  limit: number;
  owners: OwnerAccess[];
  readableOwners: OwnerAccess[];
  routineId: string;
  to: string;
}
export interface FindRoutineTotalsParams {
  // Inclusive calendar days.
  from: string;
  routineId: string;
  to: string;
  today: string;
}
export type IFinanceRoutineRepository = {
  // How many rows the routine has, in total and per task (rows without task under no key).
  countRows(routineId: string): Promise<{ byTask: Map<string, number>; total: number }>;
  // Candidates of "Link expenses": groups not linked to this routine, newest first, `limit + 1` read.
  findCandidates(params: FindRoutineCandidatesParams): Promise<RoutineLinkCandidate[]>;
  // One round of reads: owners, flags, and the routine each group is linked to now.
  findGroups(refs: RoutineGroupRef[]): Promise<RoutineGroupInfo[]>;
  // The month list, date then id ascending, `limit + 1` read (split parts are listed one by one).
  findRowById(routineId: string, rowId: string): Promise<null | RoutineRow>;
  findRowsPage(params: FindRoutineRowsPageParams): Promise<RoutineExpenseRow[]>;
  // Candidates that look like what the routine already has linked (ONE statement, best first).
  findSuggestions(params: FindRoutineSuggestionsParams): Promise<RoutineLinkCandidate[]>;
  // ONE statement: BRL rows grouped by month, task and class, plus the foreign rows one by one.
  findTotals(
    params: FindRoutineTotalsParams,
  ): Promise<{ buckets: RoutineTotalsBucket[]; foreign: RoutineForeignRow[] }>;
  // Links every group (header and rows) in ONE transaction; `moved` counts the groups that left another routine.
  linkGroups(
    routineId: string,
    taskId: null | string,
    refs: RoutineGroupRef[],
  ): Promise<{ linked: number; moved: number }>;
  // A member who leaves a family loses the links of their personal rows to its routines (both columns null).
  unlinkUserFromFamilyRoutines(userId: string, familyId: string): Promise<number>;
  // Clears the row (or its group) from the routine, task included; never deletes a transaction.
  unlinkRow(routineId: string, rowId: string, scope: RoutineUnlinkScope): Promise<void>;
  // Sets (or clears) the task of the row or its group; returns the rows changed.
  updateRowTask(
    routineId: string,
    rowId: string,
    taskId: null | string,
    scope: RoutineUnlinkScope,
  ): Promise<number>;
};
