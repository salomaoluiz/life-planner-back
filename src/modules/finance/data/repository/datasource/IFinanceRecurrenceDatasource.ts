import {
  FinancialAccount,
  FinancialCategory,
  FinancialCreditCard,
  FinancialRecurrence,
  OwnerType,
  RecurrenceStatus,
  RecurrenceUnit,
  TransactionType,
} from '@db/client';
import { FinancialTransactionWithRelations } from '@finance/data/repository/datasource/IFinanceTransactionDatasource';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { CurrencyCode } from '@finance/domain/enum/Currency';

export interface ApplyRecurrenceChangeDatasourceParams {
  delete_after?: Date | null;
  from_number: number;
  new_series?: NewSeriesDatasourceParams | null;
  replace_rows?: null | OccurrenceRowDatasourceParams[];
  row_patch: RowPatchDatasourceParams;
  series_patch: SeriesPatchDatasourceParams;
  source_id: string;
  // Spec 043 FR 11: the series that holds the rows from `from_number` on (the new one after a split) and those
  // rows take these tags; omitted keeps them (a split copies the old series' tags to the new series).
  tag_names?: string[];
}
export interface CreateOccurrenceDatasourceParams {
  category_id?: string;
  date: Date;
  description?: string;
  invoice_month?: string;
  notes?: null | string;
  number: number;
  paid?: boolean;
  // Spec 188: overrides the series' `projected` (a managed card series confirms its row as effective).
  projected?: boolean;
  recurrence_id: string;
  // Replaces the tags the occurrence would get from the series.
  tag_names?: string[];
  value?: number;
}
export interface CreateRecurrenceDatasourceParams {
  account_id?: string;
  category_id: string;
  credit_card_id?: string;
  currency: CurrencyCode;
  description: string;
  end_date: Date | null;
  // Spec 188: the numbering of a series born mid-way and the routine link of a managed series.
  first_number?: number;
  frequency_interval: number;
  frequency_unit: RecurrenceUnit;
  last_generated_number: number;
  next_occurrence_date: Date | null;
  notes?: null | string;
  owner: OwnerType;
  owner_id: string;
  projected?: boolean;
  routine_id?: null | string;
  routine_managed?: boolean;
  routine_task_id?: null | string;
  rows: OccurrenceRowDatasourceParams[];
  skipped_numbers?: number[];
  start_date: Date;
  status: RecurrenceStatus;
  tag_names?: string[];
  trip_booking_id?: null | string;
  trip_id?: null | string;
  type: TransactionType;
  value: number;
}
export type DueRecurrenceRow = Pick<
  FinancialRecurrence,
  | 'credit_card_id'
  | 'end_date'
  | 'first_number'
  | 'frequency_interval'
  | 'frequency_unit'
  | 'id'
  | 'last_generated_number'
  | 'skipped_numbers'
  | 'start_date'
  | 'to_account_id'
>;
export type FinancialRecurrenceWithRelations = {
  account: null | Pick<FinancialAccount, 'icon' | 'id' | 'name'>;
  category: Pick<
    FinancialCategory,
    'exclude_from_totals' | 'icon_color' | 'icon' | 'id' | 'name' | 'system_key'
  >;
  credit_card: null | Pick<FinancialCreditCard, 'color' | 'id' | 'last_digits' | 'title'>;
  // Spec 098: the destination of a transfer series.
  tags?: { tag: { id: string; name: string } }[];
  to_account: null | Pick<FinancialAccount, 'currency' | 'icon' | 'id' | 'name'>;
} & FinancialRecurrence;
export interface FindRecurrencesDatasourceFilter {
  // For a transfer series it matches the origin OR the destination.
  account_id?: string;
  credit_card_id?: string;
  // Spec 188: true = only the series routine tasks drive.
  managed?: boolean;
  status?: RecurrenceStatus;
  // Spec 098: transfer series (`to_account_id` set) are left out unless asked: ALL keeps both, ONLY just them.
  transfers?: 'ALL' | 'EXCLUDE' | 'ONLY';
}
export interface FutureOccurrenceNumberRow {
  occurrence_number: number;
  recurrence_id: string;
}
// Spec 188: what `endManaged` reports (the ended series and their owners, for the materialization gate).
export interface EndManagedDatasourceParams {
  reason: string;
  release: boolean;
  routine_ids: string[];
  task_ids: string[];
}
export interface EndManagedDatasourceResult {
  ended: number;
  ownerIds: string[];
}
// Spec 188: the in-place write of a managed series (`undefined` leaves a column alone, `null` clears a nullable one).
export interface ManagedSeriesPatchDatasourceParams {
  account_id?: null | string;
  category_id?: string;
  credit_card_id?: null | string;
  currency?: string;
  description?: string;
  end_date?: Date | null;
  first_number?: number;
  frequency_interval?: number;
  frequency_unit?: RecurrenceUnit;
  last_generated_number?: number;
  next_occurrence_date?: Date | null;
  notes?: null | string;
  projected?: boolean;
  routine_ended_reason?: null | string;
  routine_managed?: boolean;
  skipped_numbers?: number[];
  start_date?: Date;
  status?: RecurrenceStatus;
  value?: number;
}
// Spec 188: the real rows of a series (highest occurrence number, date of the last one).
export interface IFinanceRecurrenceDatasource {
  apply(params: ApplyRecurrenceChangeDatasourceParams): Promise<string>;
  // Spec 188: ends every ACTIVE managed series of the tasks or routines on the date of its last real row; `release` also
  // clears the flag of every managed series of them (ended ones included) so a task delete never meets the CHECK.
  endManaged(params: EndManagedDatasourceParams): Promise<EndManagedDatasourceResult>;
  // Spec 188: ONE query, the managed series of the tasks (every status), newest first.
  countBySource(source: { account_id?: string; credit_card_id?: string }): Promise<number>;
  create(params: CreateRecurrenceDatasourceParams): Promise<string>;
  createOccurrence(
    params: CreateOccurrenceDatasourceParams,
  ): Promise<FinancialTransactionWithRelations>;
  exists(access: { owner: OwnerType; owner_id: string }): Promise<boolean>;
  findActiveManagedByTaskId(taskId: string): Promise<FinancialRecurrenceWithRelations | null>;
  findActiveTransferSeriesInto(
    owners: OwnerAccess[],
    accountIds: string[],
  ): Promise<TransferSeriesRow[]>;
  findById(id: string): Promise<FinancialRecurrenceWithRelations | null>;
  findByOwners(
    owners: OwnerAccess[],
    filter?: FindRecurrencesDatasourceFilter,
  ): Promise<FinancialRecurrenceWithRelations[]>;
  findDue(owners: OwnerAccess[], horizon: Date): Promise<DueRecurrenceRow[]>;
  findFutureNumbers(
    series: { after_number: number; recurrence_id: string }[],
  ): Promise<FutureOccurrenceNumberRow[]>;
  findManagedByTaskIds(taskIds: string[]): Promise<FinancialRecurrenceWithRelations[]>;
  findOccurrences(recurrenceId: string): Promise<FinancialTransactionWithRelations[]>;
  findRealStats(recurrenceId: string): Promise<RealOccurrenceStatsRow>;
  materialize(params: MaterializeRecurrenceDatasourceParams): Promise<void>;
  removeFrom(params: RemoveRecurrenceDatasourceParams): Promise<RemoveRecurrenceDatasourceResult>;
  skipNumber(id: string, occurrenceNumber: number): Promise<void>;
  updateManaged(params: {
    id: string;
    patch: ManagedSeriesPatchDatasourceParams;
    tag_names?: string[];
  }): Promise<void>;
}
export interface MaterializeRecurrenceDatasourceParams {
  expected_last: number;
  id: string;
  last_generated_number: number;
  next_occurrence_date: Date | null;
  rows: OccurrenceRowDatasourceParams[];
  status: RecurrenceStatus;
}
export interface NewSeriesDatasourceParams {
  account_id?: string;
  category_id: string;
  credit_card_id?: string;
  currency: CurrencyCode;
  description: string;
  end_date: Date | null;
  first_number: number;
  frequency_interval: number;
  frequency_unit: RecurrenceUnit;
  last_generated_number: number;
  next_occurrence_date: Date | null;
  notes?: null | string;
  owner: OwnerType;
  owner_id: string;
  projected?: boolean;
  skipped_numbers: number[];
  start_date: Date;
  status: RecurrenceStatus;
  type: TransactionType;
  value: number;
}
export interface OccurrenceRowDatasourceParams {
  date: Date;
  invoice_month?: string;
  number: number;
  paid?: boolean;
}
export interface RealOccurrenceStatsRow {
  highest_number: number;
  last_date: Date | null;
}
export interface RemoveRecurrenceDatasourceParams {
  confirm_paid: boolean;
  delete_series: boolean;
  detach_locked: boolean;
  from_number: number;
  id: string;
  series_patch?: SeriesPatchDatasourceParams;
}
export interface RemoveRecurrenceDatasourceResult {
  deleted: number;
  detached: number;
}
export interface RowPatchDatasourceParams {
  account_id?: string;
  category_id?: string;
  credit_card_id?: string;
  description?: string;
  invoice_months?: { id: string; invoice_month: string }[];
  notes?: null | string;
  value?: number;
}
export interface SeriesPatchDatasourceParams {
  account_id?: string;
  category_id?: string;
  credit_card_id?: string;
  description?: string;
  end_date?: Date | null;
  frequency_interval?: number;
  frequency_unit?: RecurrenceUnit;
  last_generated_number?: number;
  next_occurrence_date?: Date | null;
  notes?: null | string;
  // Spec 188: why a managed series ended (the source was archived).
  routine_ended_reason?: null | string;
  skipped_numbers?: number[];
  status?: RecurrenceStatus;
  value?: number;
}
export type TransferSeriesRow = Pick<
  FinancialRecurrence,
  | 'amount_in'
  | 'end_date'
  | 'first_number'
  | 'frequency_interval'
  | 'frequency_unit'
  | 'last_generated_number'
  | 'skipped_numbers'
  | 'start_date'
  | 'to_account_id'
  | 'value'
>;
