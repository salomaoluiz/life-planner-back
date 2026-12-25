import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  RoutineGroupInfo,
  RoutineGroupRef,
  RoutineLinkCandidate,
  RoutineRow,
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
export interface FindRoutineSuggestionsParams {
  from: string;
  limit: number;
  owners: OwnerAccess[];
  readableOwners: OwnerAccess[];
  routineId: string;
  to: string;
}
export type IFinanceRoutineRepository = {
  // Candidates of "Link expenses": groups not linked to this routine, newest first, `limit + 1` read.
  findCandidates(params: FindRoutineCandidatesParams): Promise<RoutineLinkCandidate[]>;
  // One round of reads: owners, flags, and the routine each group is linked to now.
  findGroups(refs: RoutineGroupRef[]): Promise<RoutineGroupInfo[]>;
  findRowById(routineId: string, rowId: string): Promise<null | RoutineRow>;
  // Candidates that look like what the routine already has linked (ONE statement, best first).
  findSuggestions(params: FindRoutineSuggestionsParams): Promise<RoutineLinkCandidate[]>;
  // Links every group (header and rows) in ONE transaction; `moved` counts the groups that left another routine.
  linkGroups(
    routineId: string,
    taskId: null | string,
    refs: RoutineGroupRef[],
  ): Promise<{ linked: number; moved: number }>;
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
