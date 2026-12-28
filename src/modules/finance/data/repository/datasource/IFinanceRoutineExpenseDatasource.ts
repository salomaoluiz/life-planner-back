import { OwnerType } from '@db/client';
import {
  FindRoutineCandidatesParams,
  FindRoutineRowsPageParams,
  FindRoutineSuggestionsParams,
  FindRoutineTotalsParams,
} from '@finance/domain/repository';

export interface IFinanceRoutineExpenseDatasource {
  findCandidates(params: FindRoutineCandidatesParams): Promise<RoutineCandidateRecord[]>;
  findRowsPage(params: FindRoutineRowsPageParams): Promise<RoutineRowPageRecord[]>;
  findSuggestions(params: FindRoutineSuggestionsParams): Promise<RoutineCandidateRecord[]>;
  findTotals(params: FindRoutineTotalsParams): Promise<RoutineTotalsRecord[]>;
}
export interface RoutineCandidateRecord {
  category_id: null | string;
  currency: string;
  current_routine_id: null | string;
  current_routine_name: null | string;
  d: Date;
  description: string;
  frequency_interval: null | number;
  frequency_unit: null | string;
  group_id: string;
  group_type: string;
  installment_count: null | number;
  kind: string;
  owner: OwnerType;
  owner_id: string;
  projected: boolean;
  source_name: null | string;
  value: number;
}
export interface RoutineRowPageRecord {
  category_id: null | string;
  currency: string;
  d: Date;
  description: string;
  id: string;
  installment_count: null | number;
  installment_number: null | number;
  installment_plan_id: null | string;
  is_card_row: boolean;
  kind: string;
  occurrence_number: null | number;
  owner: OwnerType;
  owner_id: string;
  paid: boolean | null;
  projected: boolean;
  recurrence_id: null | string;
  routine_task_id: null | string;
  source_name: null | string;
  split_id: null | string;
  value: number;
}
// 'B' = BRL bucket (grouped), 'F' = one foreign row (`d` set, `cnt` 1).
export interface RoutineTotalsRecord {
  cnt: bigint | number;
  currency: null | string;
  d: Date | null;
  happened: boolean;
  month: string;
  row_kind: string;
  signed: bigint | number;
  task_id: null | string;
}
