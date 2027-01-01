import { Inject, Injectable } from '@nestjs/common';

import { fromCalendarDate, toCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import { FinanceRecurrenceMapper } from '@finance/data/datasource/mapper/FinanceRecurrenceMapper';
import { FinanceTransactionMapper } from '@finance/data/datasource/mapper/FinanceTransactionMapper';
import { toFrequency } from '@finance/data/datasource/mapper/Frequency';
import {
  IFinanceRecurrenceDatasource,
  ManagedSeriesPatchDatasourceParams,
  NewSeriesDatasourceParams,
  OccurrenceRowDatasourceParams,
  SeriesPatchDatasourceParams,
} from '@finance/data/repository/datasource/IFinanceRecurrenceDatasource';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import RecurrenceEntity from '@finance/domain/entity/RecurrenceEntity';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import {
  ApplyRecurrenceChangeRepositoryParams,
  CreateOccurrenceRepositoryParams,
  CreateRecurrenceRepositoryParams,
  DueRecurrence,
  EndManagedRepositoryParams,
  FindRecurrencesFilter,
  FutureOccurrenceNumber,
  IFinanceRecurrenceRepository,
  ManagedSeriesPatchRepositoryParams,
  MaterializeRecurrenceRepositoryParams,
  NewSeriesRepositoryParams,
  OccurrenceRow,
  RealOccurrenceStats,
  RemoveRecurrenceRepositoryParams,
  RemoveRecurrenceResult,
  SeriesPatchRepositoryParams,
  TransferSeriesInto,
} from '@finance/domain/repository';

@Injectable()
export class FinanceRecurrenceRepository implements IFinanceRecurrenceRepository {
  constructor(
    @Inject('IFinanceRecurrenceDatasource')
    private readonly recurrenceDatasource: IFinanceRecurrenceDatasource,
  ) {}

  async applyChange(params: ApplyRecurrenceChangeRepositoryParams): Promise<string> {
    const { rowPatch, seriesPatch } = params;

    return this.recurrenceDatasource.apply({
      delete_after: toOptionalDate(params.deleteAfter),
      from_number: params.fromNumber,
      new_series: params.newSeries ? toNewSeries(params.newSeries) : null,
      replace_rows: params.replaceRows ? params.replaceRows.map(toRow) : null,
      row_patch: {
        account_id: rowPatch.accountId,
        category_id: rowPatch.categoryId,
        credit_card_id: rowPatch.creditCardId,
        description: rowPatch.description,
        invoice_months: rowPatch.invoiceMonths?.map((item) => ({
          id: item.id,
          invoice_month: item.invoiceMonth,
        })),
        notes: rowPatch.notes,
        value: rowPatch.value,
      },
      series_patch: toSeriesPatch(seriesPatch),
      source_id: params.sourceId,
      tag_names: params.tags,
    });
  }

  async countBySource(source: { accountId?: string; creditCardId?: string }): Promise<number> {
    return this.recurrenceDatasource.countBySource({
      account_id: source.accountId,
      credit_card_id: source.creditCardId,
    });
  }

  async create(params: CreateRecurrenceRepositoryParams): Promise<string> {
    return this.recurrenceDatasource.create({
      account_id: params.accountId,
      category_id: params.categoryId,
      credit_card_id: params.creditCardId,
      currency: params.currency,
      description: params.description,
      end_date: params.endDate ? fromCalendarDate(params.endDate) : null,
      first_number: params.firstNumber,
      frequency_interval: params.frequency.interval,
      frequency_unit: params.frequency.unit,
      last_generated_number: params.lastGeneratedNumber,
      next_occurrence_date: toNullableDate(params.nextOccurrenceDate),
      notes: params.notes,
      owner: params.owner,
      owner_id: params.ownerId,
      projected: params.projected,
      routine_id: params.routineId,
      routine_managed: params.routineManaged,
      routine_task_id: params.routineTaskId,
      rows: params.rows.map(toRow),
      skipped_numbers: params.skippedNumbers,
      start_date: fromCalendarDate(params.startDate),
      status: params.status,
      tag_names: params.tags,
      trip_booking_id: params.tripBookingId,
      trip_id: params.tripId,
      type: params.type,
      value: params.value,
    });
  }

  async createOccurrence(params: CreateOccurrenceRepositoryParams): Promise<TransactionEntity> {
    const row = await this.recurrenceDatasource.createOccurrence({
      category_id: params.categoryId,
      date: fromCalendarDate(params.date),
      description: params.description,
      invoice_month: params.invoiceMonth,
      notes: params.notes,
      number: params.number,
      paid: params.paid,
      projected: params.projected,
      recurrence_id: params.recurrenceId,
      tag_names: params.tags,
      value: params.value,
    });

    return FinanceTransactionMapper.toDomain(row);
  }

  async endManaged(
    params: EndManagedRepositoryParams,
  ): Promise<{ ended: number; ownerIds: string[] }> {
    return this.recurrenceDatasource.endManaged({
      reason: params.reason,
      release: params.release,
      routine_ids: params.routineIds,
      task_ids: params.taskIds,
    });
  }

  async existsByOwner(access: OwnerAccess): Promise<boolean> {
    return this.recurrenceDatasource.exists({ owner: access.owner, owner_id: access.ownerId });
  }

  async findActiveManagedByTaskId(taskId: string): Promise<RecurrenceEntity | undefined> {
    const row = await this.recurrenceDatasource.findActiveManagedByTaskId(taskId);

    return row ? FinanceRecurrenceMapper.toDomain(row) : undefined;
  }

  async findActiveTransferSeriesInto(
    owners: OwnerAccess[],
    accountIds: string[],
  ): Promise<TransferSeriesInto[]> {
    const rows = await this.recurrenceDatasource.findActiveTransferSeriesInto(owners, accountIds);

    return rows.map((row) => ({
      amount: row.value,
      amountIn: row.amount_in,
      endDate: row.end_date ? toCalendarDate(row.end_date) : null,
      firstNumber: row.first_number,
      frequency: toFrequency(row),
      lastGeneratedNumber: row.last_generated_number,
      skippedNumbers: row.skipped_numbers,
      startDate: toCalendarDate(row.start_date),
      toAccountId: row.to_account_id,
    }));
  }

  async findById(id: string): Promise<RecurrenceEntity | undefined> {
    const result = await this.recurrenceDatasource.findById(id);

    return result ? FinanceRecurrenceMapper.toDomain(result) : undefined;
  }

  async findByOwners(
    owners: OwnerAccess[],
    filter: FindRecurrencesFilter = {},
  ): Promise<RecurrenceEntity[]> {
    const result = await this.recurrenceDatasource.findByOwners(owners, {
      account_id: filter.accountId,
      credit_card_id: filter.creditCardId,
      managed: filter.managed,
      status: filter.status,
      transfers: filter.transfers,
    });

    return result.map((row) => FinanceRecurrenceMapper.toDomain(row));
  }

  async findDue(owners: OwnerAccess[], horizon: string): Promise<DueRecurrence[]> {
    const result = await this.recurrenceDatasource.findDue(owners, fromCalendarDate(horizon));

    return result.map((row) => ({
      creditCardId: row.credit_card_id,
      endDate: row.end_date ? toCalendarDate(row.end_date) : null,
      firstNumber: row.first_number,
      frequency: toFrequency(row),
      id: row.id,
      lastGeneratedNumber: row.last_generated_number,
      skippedNumbers: row.skipped_numbers,
      startDate: toCalendarDate(row.start_date),
      toAccountId: row.to_account_id,
    }));
  }

  async findFutureNumbers(
    series: { afterNumber: number; recurrenceId: string }[],
  ): Promise<FutureOccurrenceNumber[]> {
    const rows = await this.recurrenceDatasource.findFutureNumbers(
      series.map((item) => ({ after_number: item.afterNumber, recurrence_id: item.recurrenceId })),
    );

    return rows.map((row) => ({
      occurrenceNumber: row.occurrence_number,
      recurrenceId: row.recurrence_id,
    }));
  }

  async findManagedByTaskIds(taskIds: string[]): Promise<RecurrenceEntity[]> {
    const rows = await this.recurrenceDatasource.findManagedByTaskIds(taskIds);

    return rows.map((row) => FinanceRecurrenceMapper.toDomain(row));
  }

  async findOccurrences(recurrenceId: string): Promise<TransactionEntity[]> {
    const rows = await this.recurrenceDatasource.findOccurrences(recurrenceId);

    return rows.map((row) => FinanceTransactionMapper.toDomain(row));
  }

  async findRealStats(recurrenceId: string): Promise<RealOccurrenceStats> {
    const stats = await this.recurrenceDatasource.findRealStats(recurrenceId);

    return {
      highestNumber: stats.highest_number,
      lastDate: stats.last_date ? toCalendarDate(stats.last_date) : null,
    };
  }

  async materialize(params: MaterializeRecurrenceRepositoryParams): Promise<void> {
    await this.recurrenceDatasource.materialize({
      expected_last: params.expectedLast,
      id: params.id,
      last_generated_number: params.lastGeneratedNumber,
      next_occurrence_date: toNullableDate(params.nextOccurrenceDate),
      rows: params.rows.map(toRow),
      status: params.status,
    });
  }

  async removeFrom(params: RemoveRecurrenceRepositoryParams): Promise<RemoveRecurrenceResult> {
    return this.recurrenceDatasource.removeFrom({
      confirm_paid: params.confirmPaid,
      delete_series: params.deleteSeries,
      detach_locked: params.detachLocked,
      from_number: params.fromNumber,
      id: params.id,
      series_patch: params.seriesPatch ? toSeriesPatch(params.seriesPatch) : undefined,
    });
  }

  async skipNumber(id: string, occurrenceNumber: number): Promise<void> {
    await this.recurrenceDatasource.skipNumber(id, occurrenceNumber);
  }

  async updateManaged(params: {
    id: string;
    patch: ManagedSeriesPatchRepositoryParams;
    tags?: string[];
  }): Promise<void> {
    await this.recurrenceDatasource.updateManaged({
      id: params.id,
      patch: toManagedPatch(params.patch),
      tag_names: params.tags,
    });
  }
}

// `undefined` leaves the column alone, `null` clears it.
function toManagedPatch(
  patch: ManagedSeriesPatchRepositoryParams,
): ManagedSeriesPatchDatasourceParams {
  return {
    account_id: patch.accountId,
    category_id: patch.categoryId,
    credit_card_id: patch.creditCardId,
    currency: patch.currency,
    description: patch.description,
    end_date: toOptionalDate(patch.endDate),
    first_number: patch.firstNumber,
    frequency_interval: patch.frequency?.interval,
    frequency_unit: patch.frequency?.unit,
    last_generated_number: patch.lastGeneratedNumber,
    next_occurrence_date: toOptionalDate(patch.nextOccurrenceDate),
    notes: patch.notes,
    projected: patch.projected,
    routine_ended_reason: patch.routineEndedReason,
    routine_managed: patch.routineManaged,
    skipped_numbers: patch.skippedNumbers,
    start_date: patch.startDate ? fromCalendarDate(patch.startDate) : undefined,
    status: patch.status,
    value: patch.value,
  };
}
function toNewSeries(series: NewSeriesRepositoryParams): NewSeriesDatasourceParams {
  return {
    account_id: series.accountId,
    category_id: series.categoryId,
    credit_card_id: series.creditCardId,
    currency: series.currency,
    description: series.description,
    end_date: toNullableDate(series.endDate),
    first_number: series.firstNumber,
    frequency_interval: series.frequency.interval,
    frequency_unit: series.frequency.unit,
    last_generated_number: series.lastGeneratedNumber,
    next_occurrence_date: toNullableDate(series.nextOccurrenceDate),
    notes: series.notes,
    owner: series.owner,
    owner_id: series.ownerId,
    projected: series.projected,
    skipped_numbers: series.skippedNumbers,
    start_date: fromCalendarDate(series.startDate),
    status: series.status,
    type: series.type,
    value: series.value,
  };
}
function toNullableDate(value: null | string): Date | null {
  return value ? fromCalendarDate(value) : null;
}
function toOptionalDate(value?: null | string): Date | null | undefined {
  return value === undefined ? undefined : toNullableDate(value);
}
function toRow(row: OccurrenceRow): OccurrenceRowDatasourceParams {
  return {
    date: fromCalendarDate(row.date),
    invoice_month: row.invoiceMonth,
    number: row.number,
    paid: row.paid,
  };
}
function toSeriesPatch(patch: SeriesPatchRepositoryParams): SeriesPatchDatasourceParams {
  return {
    account_id: patch.accountId,
    category_id: patch.categoryId,
    credit_card_id: patch.creditCardId,
    description: patch.description,
    end_date: toOptionalDate(patch.endDate),
    frequency_interval: patch.frequency?.interval,
    frequency_unit: patch.frequency?.unit,
    last_generated_number: patch.lastGeneratedNumber,
    next_occurrence_date: toOptionalDate(patch.nextOccurrenceDate),
    notes: patch.notes,
    routine_ended_reason: patch.routineEndedReason,
    skipped_numbers: patch.skippedNumbers,
    status: patch.status,
    value: patch.value,
  };
}
