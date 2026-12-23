import { Inject, Injectable } from '@nestjs/common';

import { IncomeMapper } from '@investment/data/datasource/mapper/IncomeMapper';
import { IncomeSeriesMapper } from '@investment/data/datasource/mapper/IncomeSeriesMapper';
import { InvestmentMapper } from '@investment/data/datasource/mapper/InvestmentMapper';
import { IIncomeDatasource } from '@investment/data/repository/datasource/IIncomeDatasource';
import {
  IncomeCategory,
  IncomeEntity,
  IncomeEventEntity,
  IncomeEventUpsert,
  IncomeFilter,
  IncomeSuggestionEntity,
  IncomeSuggestionInputs,
  IncomeSummaryTotals,
  NewSuggestionRow,
  WriteIncomeParams,
} from '@investment/domain/entity/IncomeEntity';
import { InvestmentAssetClass, InvestmentIncomeType } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import {
  DashboardIncomeRow,
  IIncomeRepository,
  MonthIncomeRow,
  PendingSuggestionEstimate,
  ReceivedIncomeGroup,
} from '@investment/domain/repository';
import { lastDayOfMonth } from '@investment/domain/service/IncomeSeriesSchedule';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class IncomeRepository implements IIncomeRepository {
  constructor(
    @Inject('IIncomeDatasource')
    private readonly datasource: IIncomeDatasource,
  ) {}

  async countPendingSuggestions(assetId: string, today: string): Promise<number> {
    return this.datasource.countPendingSuggestions(assetId, today);
  }

  async countPendingSuggestionsByAssets(assetIds: string[], today: string): Promise<number> {
    return this.datasource.countPendingSuggestionsByAssets(assetIds, today);
  }

  async createSuggestions(rows: NewSuggestionRow[]): Promise<number> {
    return this.datasource.createSuggestions(
      rows.map((row) => ({
        asset_id: row.assetId,
        event_id: row.eventId,
        quantity: row.quantity,
      })),
    );
  }

  async deleteIncome(id: string, actorUserId?: string): Promise<void> {
    if (actorUserId) {
      await this.datasource.deleteIncome(id, actorUserId);
    } else {
      await this.datasource.deleteIncome(id);
    }
  }

  async deleteStaleSuggestions(today: string): Promise<number> {
    return this.datasource.deleteStaleSuggestions(today);
  }

  async findCategoryById(id: string): Promise<IncomeCategory | undefined> {
    const row = await this.datasource.findCategoryById(id);

    return row ? IncomeMapper.toCategory(row) : undefined;
  }

  async findDashboardIncomes(
    owners: { owner: OwnerType; ownerId: string }[],
    from: string,
    to: string,
  ): Promise<DashboardIncomeRow[]> {
    const rows = await this.datasource.findDashboardIncomes(
      owners,
      InvestmentMapper.fromCalendarDate(from),
      InvestmentMapper.fromCalendarDate(to),
    );

    return rows.map((row) => ({
      assetId: row.asset_id,
      currency: row.currency,
      netAmount: row.net_amount,
      paid: row.received,
      paymentDate: InvestmentMapper.toCalendarDate(row.payment_date),
      type: InvestmentIncomeType[row.type],
    }));
  }

  async findDefaultAccountId(assetId: string): Promise<string | undefined> {
    return (await this.datasource.findDefaultAccountId(assetId)) ?? undefined;
  }

  async findEvents(
    keys: { market: QuoteMarket; ticker: string }[],
    sinceExDate: string,
  ): Promise<IncomeEventEntity[]> {
    const rows = await this.datasource.findEvents(
      keys,
      InvestmentMapper.fromCalendarDate(sinceExDate),
    );

    return rows.map((row) => IncomeMapper.toEvent(row));
  }

  async findIncomeById(id: string): Promise<IncomeEntity | undefined> {
    const row = await this.datasource.findIncomeById(id);

    return row ? IncomeMapper.toIncome(row) : undefined;
  }

  async findIncomeByTransactionId(
    transactionId: string,
  ): Promise<{ assetId: string; incomeId: string } | undefined> {
    const row = await this.datasource.findIncomeByTransactionId(transactionId);

    return row ? { assetId: row.asset_id, incomeId: row.id } : undefined;
  }

  async findIncomes(filter: IncomeFilter): Promise<IncomeEntity[]> {
    const rows = await this.datasource.findIncomes(filter);

    return rows.map((row) => IncomeMapper.toIncome(row));
  }

  async findLastIncomeCategoryId(
    owner: OwnerType,
    ownerId: string,
    type: InvestmentIncomeType,
  ): Promise<string | undefined> {
    return (await this.datasource.findLastIncomeCategoryId(owner, ownerId, type)) ?? undefined;
  }

  async findMonthIncomesByOwners(
    owners: { owner: OwnerType; ownerId: string }[],
    from: string,
    to: string,
  ): Promise<MonthIncomeRow[]> {
    const rows = await this.datasource.findMonthIncomesByOwners(
      owners,
      InvestmentMapper.fromCalendarDate(from),
      InvestmentMapper.fromCalendarDate(to),
    );

    return rows.map((row) => ({
      currency: row.currency,
      netAmount: row.net_amount,
      paymentDate: InvestmentMapper.toCalendarDate(row.payment_date),
      received: row.received,
    }));
  }

  async findPendingSuggestionEstimates(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
  }): Promise<PendingSuggestionEstimate[]> {
    const range = rangeOf(params.months);

    if (!range) {
      return [];
    }

    const rows = await this.datasource.findPendingSuggestionEstimates({
      ...range,
      owner: params.owner,
      ownerId: params.ownerId,
    });

    return rows.map((row) => ({
      amountPerUnit: row.amount_per_unit,
      currency: row.currency,
      paymentDate: row.payment_date,
      quantity: row.quantity,
    }));
  }

  async findPendingSuggestions(
    assetIds: string[],
    today: string,
  ): Promise<IncomeSuggestionEntity[]> {
    if (assetIds.length === 0) {
      return [];
    }

    const rows = await this.datasource.findPendingSuggestions(assetIds, today);

    return rows.map((row) => IncomeMapper.toSuggestion(row));
  }

  async findPlannedIncomeGroups(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
  }): Promise<ReceivedIncomeGroup[]> {
    const range = rangeOf(params.months);

    if (!range) {
      return [];
    }

    const rows = await this.datasource.findPlannedIncomeGroups({
      ...range,
      owner: params.owner,
      ownerId: params.ownerId,
    });

    return rows.map((row) => ({
      count: row.count,
      currency: row.currency,
      netAmount: row.net_amount,
      paymentDate: row.payment_date,
    }));
  }

  async findReceivedIncomeGroups(params: {
    months: string[];
    owner: OwnerType;
    ownerId: string;
  }): Promise<ReceivedIncomeGroup[]> {
    const months = [...new Set(params.months)].sort();

    if (months.length === 0) {
      return [];
    }

    const rows = await this.datasource.findReceivedIncomeGroups({
      from: `${months[0]}-01`,
      owner: params.owner,
      ownerId: params.ownerId,
      to: lastDayOfMonth(`${months[months.length - 1]}-01`),
    });

    return rows.map((row) => ({
      count: row.count,
      currency: row.currency,
      netAmount: row.net_amount,
      paymentDate: row.payment_date,
    }));
  }

  async findSuggestionById(id: string): Promise<IncomeSuggestionEntity | undefined> {
    const row = await this.datasource.findSuggestionById(id);

    return row ? IncomeMapper.toSuggestion(row) : undefined;
  }

  async findSuggestionInputs(
    keys: { market: QuoteMarket; ticker: string }[],
  ): Promise<IncomeSuggestionInputs> {
    const row = await this.datasource.findSuggestionInputs(keys);

    return {
      assets: row.assets.map((asset) => ({
        assetClass: InvestmentAssetClass[asset.asset_class],
        assetId: asset.asset_id,
        market: QuoteMarket[asset.market as keyof typeof QuoteMarket],
        operations: asset.operations.map((operation) =>
          InvestmentMapper.toPositionOperation(operation),
        ),
        ticker: asset.ticker,
      })),
      existing: row.existing.map((item) => `${item.asset_id}:${item.event_id}`),
      incomes: row.incomes.map((income) => ({
        assetId: income.asset_id,
        exDate: income.ex_date ? InvestmentMapper.toCalendarDate(income.ex_date) : null,
        paymentDate: InvestmentMapper.toCalendarDate(income.payment_date),
        seriesId: income.series_id,
        type: income.type as InvestmentIncomeType,
      })),
      series: row.series.map((item) => IncomeSeriesMapper.toSeries(item)),
    };
  }

  async incomeTotals(
    assetId: string,
    yearFrom: string,
    yearTo: string,
  ): Promise<IncomeSummaryTotals> {
    return this.datasource.incomeTotals(
      assetId,
      InvestmentMapper.fromCalendarDate(yearFrom),
      InvestmentMapper.fromCalendarDate(yearTo),
    );
  }

  async rejectSuggestion(id: string, userId: string): Promise<void> {
    await this.datasource.rejectSuggestion(id, userId);
  }

  async runExclusive(key: number, fn: () => Promise<void>): Promise<boolean> {
    return this.datasource.runExclusive(key, fn);
  }

  async sumReceivedByAsset(assetId: string, from: string, to: string) {
    return this.datasource.sumReceivedByAsset(
      assetId,
      InvestmentMapper.fromCalendarDate(from),
      InvestmentMapper.fromCalendarDate(to),
    );
  }

  async upsertEvents(rows: IncomeEventUpsert[]): Promise<IncomeEventEntity[]> {
    const events = await this.datasource.upsertEvents(rows);

    return events.map((event) => IncomeMapper.toEvent(event));
  }

  async writeIncome(params: WriteIncomeParams): Promise<string> {
    return this.datasource.writeIncome(params);
  }
}

// First day of the first month to the last day of the last one; undefined without months.
function rangeOf(months: string[]): { from: string; to: string } | undefined {
  const sorted = [...new Set(months)].sort();

  if (sorted.length === 0) {
    return undefined;
  }

  return { from: `${sorted[0]}-01`, to: lastDayOfMonth(`${sorted[sorted.length - 1]}-01`) };
}
