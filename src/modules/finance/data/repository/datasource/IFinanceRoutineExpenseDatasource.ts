import { OwnerType } from '@db/client';
import {
  FindRoutineCandidatesParams,
  FindRoutineSuggestionsParams,
} from '@finance/domain/repository';

export interface IFinanceRoutineExpenseDatasource {
  findCandidates(params: FindRoutineCandidatesParams): Promise<RoutineCandidateRecord[]>;
  findSuggestions(params: FindRoutineSuggestionsParams): Promise<RoutineCandidateRecord[]>;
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
