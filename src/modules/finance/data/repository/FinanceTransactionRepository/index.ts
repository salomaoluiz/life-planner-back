import { Inject, Injectable } from '@nestjs/common';

import { fromCalendarDate, toCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import { FinanceTransactionMapper } from '@finance/data/datasource/mapper/FinanceTransactionMapper';
import { IFinanceTransactionDatasource } from '@finance/data/repository/datasource/IFinanceTransactionDatasource';
import { DescriptionDictionaryEntry } from '@finance/domain/entity/DescriptionDictionaryEntry';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';
import {
  SystemCategoryKey,
  TransactionExternalLock,
  TransactionSource,
  TransactionType,
} from '@finance/domain/enum';
import { CurrencyCode } from '@finance/domain/enum/Currency';
import {
  CardInvoicePurchaseCount,
  CardInvoiceRef,
  CardInvoiceTotal,
  CreateTransactionRepositoryParams,
  DashboardSum,
  DashboardSumsQuery,
  DescriptionDictionaryQuery,
  DuplicateCandidate,
  DuplicateQuery,
  ExportQuery,
  IFinanceTransactionRepository,
  ProjectedPurchase,
  TransactionQuery,
  TransactionScalars,
  UnpaidAccountRow,
  UpdateTransactionRepositoryParams,
} from '@finance/domain/repository';
import { FxRateSource } from '@finance/domain/service/LocalAmount';
import { SearchTerms } from '@finance/domain/service/TransactionSearch';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class FinanceTransactionRepository implements IFinanceTransactionRepository {
  constructor(
    @Inject('IFinanceTransactionDatasource')
    private readonly transactionDatasource: IFinanceTransactionDatasource,
  ) {}

  async countByAccountId(accountId: string): Promise<number> {
    return this.transactionDatasource.countByAccountId(accountId);
  }

  async countByCategoryIds(categoryIds: string[]): Promise<number> {
    return this.transactionDatasource.countByCategoryIds(categoryIds);
  }

  async countByCreditCardId(creditCardId: string): Promise<number> {
    return this.transactionDatasource.countByCreditCardId(creditCardId);
  }

  async countCardPurchasesByInvoice(keys: CardInvoiceRef[]): Promise<CardInvoicePurchaseCount[]> {
    const rows = await this.transactionDatasource.countCardPurchases(
      keys.map((key) => ({ credit_card_id: key.creditCardId, invoice_month: key.invoiceMonth })),
    );

    return rows.map((row) => ({
      count: row.count,
      creditCardId: row.credit_card_id,
      invoiceMonth: row.invoice_month,
    }));
  }

  async countTransactionsForExport(query: ExportQuery): Promise<number> {
    return this.transactionDatasource.countForExport(toExportParams(query));
  }

  async createManyTransactions(rows: CreateTransactionRepositoryParams[]): Promise<number> {
    return this.transactionDatasource.createMany(rows.map((row) => toCreateParams(row)));
  }

  async createTransaction(params: CreateTransactionRepositoryParams): Promise<TransactionEntity> {
    const result = await this.transactionDatasource.create(toCreateParams(params));

    return FinanceTransactionMapper.toDomain(result);
  }

  async deleteTransaction(id: string): Promise<void> {
    await this.transactionDatasource.delete(id);
  }

  async existsByOwner(access: OwnerAccess): Promise<boolean> {
    return this.transactionDatasource.exists({ owner: access.owner, owner_id: access.ownerId });
  }

  async findCardPurchases(
    keys: CardInvoiceRef[],
    search?: SearchTerms,
  ): Promise<TransactionEntity[]> {
    const result = await this.transactionDatasource.findCardPurchases(
      keys.map((key) => ({ credit_card_id: key.creditCardId, invoice_month: key.invoiceMonth })),
      search,
    );

    return result.map((row) => FinanceTransactionMapper.toDomain(row));
  }

  async findDescriptionDictionary(
    query: DescriptionDictionaryQuery,
  ): Promise<DescriptionDictionaryEntry[]> {
    const rows = await this.transactionDatasource.findDescriptionDictionary(query);

    return rows.map((row) => ({
      accountId: row.account_id ?? undefined,
      categoryId: row.category_id,
      count: row.count,
      creditCardId: row.credit_card_id ?? undefined,
      currency: row.currency as CurrencyCode,
      description: row.description,
      fixedAmount: row.fixed_amount ?? undefined,
      lastUsedAt: row.last_used_at,
      owner: row.owner as unknown as OwnerType,
      ownerId: row.owner_id,
      score: row.score,
      tagIds: row.tag_ids ?? [],
      type: row.type as unknown as TransactionType,
    }));
  }

  async findDuplicateCandidates(query: DuplicateQuery): Promise<DuplicateCandidate[]> {
    const rows = await this.transactionDatasource.findDuplicateCandidates({
      from: query.from,
      owner: query.owner.owner,
      owner_id: query.owner.ownerId,
      to: query.to,
    });

    return rows.map((row) => ({
      accountId: row.account_id,
      creditCardId: row.credit_card_id,
      date: row.date.toISOString().slice(0, 10),
      description: row.description,
      type: TransactionType[row.type],
      value: row.value,
    }));
  }

  async findInvoiceTotals(creditCardIds: string[]): Promise<CardInvoiceTotal[]> {
    const rows = await this.transactionDatasource.findInvoiceTotals(creditCardIds);

    return rows.map((row) => ({
      amount: row.amount,
      creditCardId: row.credit_card_id,
      earlyPaid: row.early_paid,
      invoiceMonth: row.invoice_month,
      projectedAmount: row.projected_amount,
      projectedCount: row.projected_count,
    }));
  }

  async findProjectedByInvoice(
    creditCardId: string,
    invoiceMonth: string,
  ): Promise<ProjectedPurchase[]> {
    const rows = await this.transactionDatasource.findProjectedByInvoice(
      creditCardId,
      invoiceMonth,
    );

    return rows.map((row) => ({
      date: toCalendarDate(row.date),
      description: row.description,
      id: row.id,
      recurrenceId: row.recurrence_id,
      value: row.value,
    }));
  }

  async findTransactionById(id: string): Promise<TransactionEntity | undefined> {
    const result = await this.transactionDatasource.findById(id);

    return result ? FinanceTransactionMapper.toDomain(result) : undefined;
  }

  async findTransactions(
    owners: OwnerAccess[],
    source: TransactionSource = TransactionSource.ACCOUNT,
    filter?: TransactionQuery,
  ): Promise<TransactionEntity[]> {
    const result = await this.transactionDatasource.findByOwners(owners, source, {
      ...filter,
      invoiceRefs: filter?.invoiceRefs?.map((ref) => ({
        credit_card_id: ref.creditCardId,
        invoice_month: ref.invoiceMonth,
      })),
    });

    return result.map((row) => FinanceTransactionMapper.toDomain(row));
  }

  async findTransactionScalarsById(id: string): Promise<TransactionScalars | undefined> {
    const row = await this.transactionDatasource.findScalarsById(id);

    if (!row) {
      return undefined;
    }

    return {
      accountId: row.account_id,
      amountEstimated: row.amount_estimated,
      category: {
        systemKey: row.category.system_key
          ? SystemCategoryKey[row.category.system_key as keyof typeof SystemCategoryKey]
          : null,
      },
      categoryId: row.category_id,
      creditCardId: row.credit_card_id,
      currency: row.currency as CurrencyCode,
      date: toCalendarDate(row.date),
      externalLock: row.external_lock ? TransactionExternalLock[row.external_lock] : null,
      id: row.id,
      installmentNumber: row.installment_number,
      installmentPlanId: row.installment_plan_id,
      invoiceMonth: row.invoice_month,
      local:
        row.original_amount !== null &&
        row.original_currency !== null &&
        row.fx_rate !== null &&
        row.fx_rate_source !== null
          ? {
              fxRate: row.fx_rate.toFixed(6),
              fxRateSource: row.fx_rate_source as FxRateSource,
              originalAmount: row.original_amount,
              originalCurrency: row.original_currency,
            }
          : null,
      occurrenceNumber: row.occurrence_number,
      owner: OwnerType[row.owner],
      ownerId: row.owner_id,
      paid: row.paid === true,
      projected: row.projected,
      recurrenceId: row.recurrence_id,
      splitId: row.split_id,
      stockPurchaseId: row.stock_purchase_id,
      type: TransactionType[row.type],
    };
  }

  async findTransactionsForExport(query: ExportQuery): Promise<TransactionEntity[]> {
    const result = await this.transactionDatasource.findForExport(toExportParams(query));

    return result.map((row) => FinanceTransactionMapper.toDomain(row));
  }

  async findUnpaidAccountRows(owners: OwnerAccess[], to: string): Promise<UnpaidAccountRow[]> {
    const rows = await this.transactionDatasource.findUnpaidAccountRows(owners, to);

    return rows.map((row) => ({
      accountId: row.account_id,
      categoryId: row.category_id,
      currency: row.currency as CurrencyCode,
      date: toCalendarDate(row.date),
      description: row.description,
      id: row.id,
      occurrenceNumber: row.occurrence_number,
      owner: OwnerType[row.owner],
      ownerId: row.owner_id,
      recurrenceId: row.recurrence_id,
      splitDescription: row.split?.description ?? null,
      splitId: row.split_id,
      type: TransactionType[row.type],
      value: row.value,
    }));
  }

  async sumDashboardRows(query: DashboardSumsQuery): Promise<DashboardSum[]> {
    const rows = await this.transactionDatasource.sumDashboardRows({
      account_ids: query.accountIds,
      amount_max: query.amountRange?.maxCents,
      amount_min: query.amountRange?.minCents,
      by_tag: query.byTag,
      category_ids: query.categoryIds,
      credit_card_ids: query.creditCardIds,
      currency: query.currency,
      from: query.from,
      invoice_refs: query.invoiceRefs.map((ref) => ({
        credit_card_id: ref.creditCardId,
        invoice_month: ref.invoiceMonth,
      })),
      owners: query.owners,
      q: query.q,
      search_category_ids: query.searchCategoryIds,
      source: query.source,
      tag_ids: query.tagIds,
      to: query.to,
    });

    return rows.map((row) => ({
      amount: row.amount,
      categoryId: row.category_id,
      count: row.count,
      creditCardId: row.credit_card_id,
      date: row.date,
      invoiceMonth: row.invoice_month,
      paid: row.paid,
      projected: row.projected,
      tagId: row.tag_id,
      type: TransactionType[row.type],
    }));
  }

  async updateTransaction(params: UpdateTransactionRepositoryParams): Promise<TransactionEntity> {
    const result = await this.transactionDatasource.update({
      account_id: params.accountId,
      amount_estimated: params.amountEstimated,
      category_id: params.categoryId,
      credit_card_id: params.creditCardId,
      date: params.date === undefined ? undefined : fromCalendarDate(params.date),
      description: params.description,
      fx_rate: params.local?.fxRate,
      fx_rate_source: params.local?.fxRate === undefined ? undefined : 'MANUAL',
      id: params.id,
      invoice_month: params.invoiceMonth,
      iof_amount: params.iofAmount,
      notes: params.notes,
      original_amount: params.local?.originalAmount,
      owner: params.owner,
      owner_id: params.ownerId,
      paid: params.paid,
      projected: params.projected,
      tag_names: params.tags,
      type: params.type,
      value: params.value,
    });

    return FinanceTransactionMapper.toDomain(result);
  }
}

export function toCreateParams(params: CreateTransactionRepositoryParams) {
  return {
    account_id: params.accountId,
    category_id: params.categoryId,
    credit_card_id: params.creditCardId,
    currency: params.currency,
    date: fromCalendarDate(params.date),
    description: params.description,
    ...(params.financingId === undefined ? {} : { financing_id: params.financingId }),
    ...(params.inboxItemId === undefined ? {} : { inbox_item_id: params.inboxItemId }),
    invoice_month: params.invoiceMonth,
    local: params.local,
    notes: params.notes,
    owner: params.owner,
    owner_id: params.ownerId,
    paid: params.paid,
    projected: params.projected,
    ...(params.recordedBy === undefined ? {} : { recorded_by: params.recordedBy }),
    tag_names: params.tags,
    trip_booking_id: params.tripBookingId,
    trip_id: params.tripId,
    type: params.type,
    value: params.value,
  };
}

function toExportParams(query: ExportQuery) {
  return {
    account_ids: query.accountIds,
    credit_card_ids: query.creditCardIds,
    from: query.from,
    owners: query.owners,
    to: query.to,
    trip_id: query.tripId,
  };
}
