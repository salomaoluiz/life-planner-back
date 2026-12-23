import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';

import { InvestmentIncomeEvent, OwnerType, Prisma } from '@db/client';
import {
  applyDeltas,
  ledgerDeltasFor,
  LinkedRow,
  lockAccounts,
  lockAsset,
} from '@investment/data/datasource/financeLink';
import {
  InvestmentMapper,
  POSITION_SELECT,
} from '@investment/data/datasource/mapper/InvestmentMapper';
import { toOwnerWhere } from '@investment/data/datasource/mapper/OwnerWhere';
import {
  lockedOwnerOf,
  ReinvestmentMonthRef,
  syncReinvestmentMonths,
} from '@investment/data/datasource/reinvestment';
import {
  CategoryRow,
  IIncomeDatasource,
  IncomeRow,
  PendingSuggestionEstimateRow,
  ReceivedIncomeGroupRow,
  SuggestionInputsRow,
  SuggestionRow,
} from '@investment/data/repository/datasource/IIncomeDatasource';
import {
  IncomeEventUpsert,
  IncomeFilter,
  WriteIncomeParams,
} from '@investment/domain/entity/IncomeEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { IReinvestmentSync, REINVESTMENT_SYNC } from '@investment/domain/repository';
import { mayOverwrite, priorityOf } from '@investment/domain/service/EventSourcePriority';
import { Database } from '@shared/infra/db/Database';

const ROW_SELECT = { account_id: true, category_id: true, paid: true } as const;
const LINKED_SELECT = { account_id: true, paid: true, type: true, value: true } as const;
const INCOME_INCLUDE = {
  asset: { select: { asset_class: true } },
  transaction: { select: ROW_SELECT },
} as const;

@Injectable()
export class IncomeDatasource implements IIncomeDatasource {
  constructor(
    private readonly db: Database,
    @Optional()
    @Inject(REINVESTMENT_SYNC)
    private readonly reinvestmentSync?: IReinvestmentSync,
  ) {}

  async countPendingSuggestions(assetId: string, today: string): Promise<number> {
    return this.db.client.investmentIncomeSuggestion.count({
      where: { asset_id: assetId, event: upcomingEvent(today), status: 'PENDING' },
    });
  }

  async countPendingSuggestionsByAssets(assetIds: string[], today: string): Promise<number> {
    if (assetIds.length === 0) {
      return 0;
    }

    return this.db.client.investmentIncomeSuggestion.count({
      where: { asset_id: { in: assetIds }, event: upcomingEvent(today), status: 'PENDING' },
    });
  }

  async createSuggestions(
    rows: { asset_id: string; event_id: string; quantity: string }[],
  ): Promise<number> {
    if (rows.length === 0) {
      return 0;
    }

    const result = await this.db.client.investmentIncomeSuggestion.createMany({
      data: rows,
      skipDuplicates: true,
    });

    return result.count;
  }

  // fix-8: pending suggestions without a payment date, or with one before `today`, do not stay in the database.
  async deleteIncome(id: string, actorUserId?: string): Promise<void> {
    await this.db.runInTransaction(async () => {
      const tx = this.db.client;
      const existing = await tx.investmentIncome.findUnique({
        include: {
          asset: { select: { owner: true, owner_id: true } },
          transaction: { select: LINKED_SELECT },
        },
        where: { id },
      });

      if (!existing) {
        return;
      }

      await lockAsset(tx, existing.asset_id);
      await lockAccounts(
        tx,
        existing.transaction?.account_id ? [existing.transaction.account_id] : [],
      );
      await tx.investmentIncome.delete({ where: { id } });

      if (existing.transaction_id) {
        await tx.financialTransaction.delete({ where: { id: existing.transaction_id } });
      }

      // Only a received row ever moved the ledger (spec 033).
      await applyDeltas(
        tx,
        ledgerDeltasFor(existing.transaction?.paid ? toLinkedRow(existing.transaction) : undefined),
      );

      // FR 21: an income that came from a suggestion never comes back.
      if (existing.suggestion_id) {
        await tx.investmentIncomeSuggestion.update({
          data: { status: 'DISMISSED' },
          where: { id: existing.suggestion_id },
        });
      }

      // Spec 165 FR 15: deleting a received income recalculates its month inside this transaction.
      if (existing.received && existing.asset) {
        await syncReinvestmentMonths(this.reinvestmentSync, {
          actorUserId,
          refs: [
            {
              month: InvestmentMapper.toCalendarDate(existing.payment_date).slice(0, 7),
              owner: lockedOwnerOf(existing.asset),
            },
          ],
        });
      }
    });
  }

  async deleteStaleSuggestions(today: string): Promise<number> {
    const result = await this.db.client.investmentIncomeSuggestion.deleteMany({
      where: {
        event: {
          OR: [
            { payment_date: null },
            { payment_date: { lt: InvestmentMapper.fromCalendarDate(today) } },
          ],
        },
        status: 'PENDING',
      },
    });

    return result.count;
  }

  async findCategoryById(id: string): Promise<CategoryRow | null> {
    return this.db.client.financialCategory.findUnique({
      include: { scopes: true },
      where: { id },
    });
  }

  // The earliest BUY (by date, creation, id) that has a finance row.
  async findDefaultAccountId(assetId: string): Promise<null | string> {
    const operation = await this.db.client.investmentOperation.findFirst({
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
      select: { account_id: true },
      where: {
        account_id: { not: null },
        asset_id: assetId,
        transaction_id: { not: null },
        type: 'BUY',
      },
    });

    return operation?.account_id ?? null;
  }

  async findEvents(
    keys: { market: string; ticker: string }[],
    sinceExDate: Date,
  ): Promise<InvestmentIncomeEvent[]> {
    if (keys.length === 0) {
      return [];
    }

    return this.db.client.investmentIncomeEvent.findMany({
      orderBy: [{ ex_date: 'asc' }, { id: 'asc' }],
      where: {
        ex_date: { gte: sinceExDate },
        OR: keys.map((key) => ({ market: key.market as 'B3' | 'US', ticker: key.ticker })),
      },
    });
  }

  async findIncomeById(id: string): Promise<IncomeRow | null> {
    return this.db.client.investmentIncome.findUnique({ include: INCOME_INCLUDE, where: { id } });
  }

  async findIncomeByTransactionId(transactionId: string) {
    return this.db.client.investmentIncome.findUnique({
      select: { asset_id: true, id: true },
      where: { transaction_id: transactionId },
    });
  }

  // Keyset on `(payment_date desc, id desc)`; the caller asks for `limit + 1` rows to know if there is a next page.
  async findDashboardIncomes(owners: OwnerAccess[], from: Date, to: Date) {
    return this.db.client.investmentIncome.findMany({
      select: {
        asset_id: true,
        currency: true,
        net_amount: true,
        payment_date: true,
        received: true,
        type: true,
      },
      where: { asset: toOwnerWhere(owners), payment_date: { gte: from, lte: to } },
    });
  }

  async findIncomes(filter: IncomeFilter): Promise<IncomeRow[]> {
    const and: Prisma.InvestmentIncomeWhereInput[] = [];

    if (filter.cursor) {
      const date = InvestmentMapper.fromCalendarDate(filter.cursor.paymentDate);

      and.push({
        OR: [{ payment_date: { lt: date } }, { id: { lt: filter.cursor.id }, payment_date: date }],
      });
    }
    if (filter.status) {
      and.push({ received: filter.status === 'RECEIVED' });
    }

    return this.db.client.investmentIncome.findMany({
      include: INCOME_INCLUDE,
      orderBy: [{ payment_date: 'desc' }, { id: 'desc' }],
      take: filter.limit,
      where: {
        AND: and,
        ...(filter.assetId ? { asset_id: filter.assetId } : { asset: toOwnerWhere(filter.owners) }),
        ...(filter.type ? { type: filter.type } : {}),
        ...(filter.from || filter.to
          ? {
              payment_date: {
                ...(filter.from ? { gte: InvestmentMapper.fromCalendarDate(filter.from) } : {}),
                ...(filter.to ? { lte: InvestmentMapper.fromCalendarDate(filter.to) } : {}),
              },
            }
          : {}),
      },
    });
  }

  async findLastIncomeCategoryId(
    owner: OwnerType,
    ownerId: string,
    type: string,
  ): Promise<null | string> {
    const income = await this.db.client.investmentIncome.findFirst({
      orderBy: [{ payment_date: 'desc' }, { created_at: 'desc' }, { id: 'desc' }],
      select: { transaction: { select: { category_id: true } } },
      where: {
        asset: { owner, owner_id: ownerId },
        transaction_id: { not: null },
        type: type as 'DIVIDEND',
      },
    });

    return income?.transaction?.category_id ?? null;
  }

  async findMonthIncomesByOwners(owners: OwnerAccess[], from: Date, to: Date) {
    return this.db.client.investmentIncome.findMany({
      select: { currency: true, net_amount: true, payment_date: true, received: true },
      where: {
        asset: toOwnerWhere(owners),
        payment_date: { gte: from, lte: to },
      },
    });
  }

  // Spec 165 FR 11: one grouped query for all requested months (the owner filter joins `investment_assets`). `count`
  // lets a group without FX count its incomes in `missingFxCount`.
  async findPendingSuggestions(assetIds: string[], today: string): Promise<SuggestionRow[]> {
    return this.db.client.investmentIncomeSuggestion.findMany({
      include: { event: true },
      orderBy: [{ event: { payment_date: 'asc' } }, { asset: { ticker: 'asc' } }, { id: 'asc' }],
      where: { asset_id: { in: assetIds }, event: upcomingEvent(today), status: 'PENDING' },
    });
  }

  // Spec 172 FR 6: ONE query of the PENDING suggestions whose event is paid in [from, to] (a suggestion already turned
  // into an income is no longer PENDING, so it counts once, as the income).
  async findPendingSuggestionEstimates(params: {
    from: string;
    owner: OwnerType;
    ownerId: string;
    to: string;
  }): Promise<PendingSuggestionEstimateRow[]> {
    const rows = await this.db.client.investmentIncomeSuggestion.findMany({
      select: {
        event: { select: { amount_per_unit: true, currency: true, payment_date: true } },
        quantity: true,
      },
      where: {
        asset: { owner: params.owner, owner_id: params.ownerId },
        event: { payment_date: { gte: new Date(params.from), lte: new Date(params.to) } },
        status: 'PENDING',
      },
    });

    return rows.map((row) => ({
      amount_per_unit: row.event.amount_per_unit.toFixed(8),
      currency: row.event.currency,
      payment_date: (row.event.payment_date as Date).toISOString().slice(0, 10),
      quantity: row.quantity.toFixed(8),
    }));
  }

  // Spec 172 FR 6: the planned (not received) twin of `findReceivedIncomeGroups`.
  async findPlannedIncomeGroups(params: {
    from: string;
    owner: OwnerType;
    ownerId: string;
    to: string;
  }): Promise<ReceivedIncomeGroupRow[]> {
    return this.db.client.$queryRaw<ReceivedIncomeGroupRow[]>(
      Prisma.sql`
        SELECT to_char(i."payment_date", 'YYYY-MM-DD') AS "payment_date",
          i."currency" AS "currency",
          i."net_amount" AS "net_amount",
          COUNT(*)::int AS "count"
        FROM "investment_incomes" i
        JOIN "investment_assets" a ON a."id" = i."asset_id"
        WHERE a."owner" = ${params.owner}::"OwnerType"
          AND a."owner_id" = ${params.ownerId}
          AND i."received" = false
          AND i."payment_date" >= ${params.from}::date
          AND i."payment_date" <= ${params.to}::date
        GROUP BY i."payment_date", i."currency", i."net_amount"`,
    );
  }

  async findReceivedIncomeGroups(params: {
    from: string;
    owner: OwnerType;
    ownerId: string;
    to: string;
  }): Promise<ReceivedIncomeGroupRow[]> {
    const rows = await this.db.client.$queryRaw<
      { count: number; currency: string; net_amount: number; payment_date: string }[]
    >(
      Prisma.sql`
        SELECT to_char(i."payment_date", 'YYYY-MM-DD') AS "payment_date",
          i."currency" AS "currency",
          i."net_amount" AS "net_amount",
          COUNT(*)::int AS "count"
        FROM "investment_incomes" i
        JOIN "investment_assets" a ON a."id" = i."asset_id"
        WHERE a."owner" = ${params.owner}::"OwnerType"
          AND a."owner_id" = ${params.ownerId}
          AND i."received" = true
          AND i."payment_date" >= ${params.from}::date
          AND i."payment_date" <= ${params.to}::date
        GROUP BY i."payment_date", i."currency", i."net_amount"`,
    );

    return rows;
  }

  async findSuggestionById(id: string): Promise<null | SuggestionRow> {
    return this.db.client.investmentIncomeSuggestion.findUnique({
      include: { event: true },
      where: { id },
    });
  }

  async findSuggestionInputs(
    keys: { market: string; ticker: string }[],
  ): Promise<SuggestionInputsRow> {
    const assets = await this.db.client.investmentAsset.findMany({
      select: {
        asset_class: true,
        id: true,
        operations: {
          select: POSITION_SELECT,
        },
        ticker: true,
      },
      where: {
        asset_class: { in: ['BR_STOCK', 'BR_REIT', 'FOREIGN_STOCK'] },
        OR: keys.map((key) => ({ ticker: key.ticker })),
        status: 'ACTIVE',
      },
    });
    const wanted = new Set(keys.map((key) => `${key.market}:${key.ticker}`));
    const matched = assets.flatMap((asset) => {
      const market = asset.asset_class === 'FOREIGN_STOCK' ? 'US' : 'B3';

      return asset.ticker && wanted.has(`${market}:${asset.ticker}`)
        ? [
            {
              asset_class: asset.asset_class,
              asset_id: asset.id,
              market,
              operations: asset.operations,
              ticker: asset.ticker,
            },
          ]
        : [];
    });
    const ids = matched.map((asset) => asset.asset_id);
    const [existing, incomes, series] = await Promise.all([
      this.db.client.investmentIncomeSuggestion.findMany({
        select: { asset_id: true, event_id: true },
        where: { asset_id: { in: ids } },
      }),
      this.db.client.investmentIncome.findMany({
        select: {
          asset_id: true,
          ex_date: true,
          payment_date: true,
          series_id: true,
          type: true,
        },
        where: { asset_id: { in: ids } },
      }),
      this.db.client.investmentIncomeSeries.findMany({
        where: { asset_id: { in: ids }, ended_at: null },
      }),
    ]);

    return { assets: matched, existing, incomes, series };
  }

  async incomeTotals(assetId: string, yearFrom: Date, yearTo: Date) {
    const [received, planned] = await Promise.all([
      this.db.client.investmentIncome.aggregate({
        _sum: { net_amount: true },
        where: {
          asset_id: assetId,
          payment_date: { gte: yearFrom, lte: yearTo },
          received: true,
        },
      }),
      this.db.client.investmentIncome.aggregate({
        _sum: { net_amount: true },
        where: { asset_id: assetId, received: false },
      }),
    ]);

    return {
      planned: planned._sum.net_amount ?? 0,
      received: received._sum.net_amount ?? 0,
    };
  }

  async rejectSuggestion(id: string, userId: string): Promise<void> {
    await this.db.client.investmentIncomeSuggestion.update({
      data: { decided_at: new Date(), decided_by: userId, status: 'REJECTED' },
      where: { id },
    });
  }

  async sumReceivedByAsset(assetId: string, from: Date, to: Date) {
    const rows = await this.db.client.investmentIncome.groupBy({
      _sum: { net_amount: true },
      by: ['currency'],
      where: { asset_id: assetId, payment_date: { gte: from, lte: to }, received: true },
    });

    return rows.map((row) => ({ currency: row.currency, netAmount: row._sum.net_amount ?? 0 }));
  }

  // Holds a transaction-level advisory lock for the whole run: it is released when the transaction ends.
  async runExclusive(key: number, fn: () => Promise<void>): Promise<boolean> {
    return this.db.client.$transaction(
      async (tx) => {
        const [row] = await tx.$queryRaw<{ locked: boolean }[]>(
          Prisma.sql`SELECT pg_try_advisory_xact_lock(${key}) AS locked`,
        );

        if (!row?.locked) {
          return false;
        }

        await fn();

        return true;
      },
      { maxWait: 5000, timeout: 120_000 },
    );
  }

  // Spec 132 FR 14-15: the key carries no source. A higher-priority source overwrites amount, payment date and type
  // of an event another source already stored (same key, or the same ex-date with another type); a lower one never
  // does. Pending suggestions point to the event row, so they follow the new values.
  private async upsertEvent(row: IncomeEventUpsert): Promise<InvestmentIncomeEvent | null> {
    const events = this.db.client.investmentIncomeEvent;
    const exDate = InvestmentMapper.fromCalendarDate(row.exDate);
    const data = {
      amount_per_unit: row.amountPerUnit,
      currency: row.currency,
      ex_date: exDate,
      fetched_at: row.fetchedAt,
      market: row.market,
      payment_date: row.paymentDate ? InvestmentMapper.fromCalendarDate(row.paymentDate) : null,
      source: row.source,
      ticker: row.ticker,
      type: row.type,
    };
    const byKey = await events.findUnique({ where: { event_key: row.eventKey } });

    if (byKey) {
      return mayOverwrite(row.market, byKey.source, row.source)
        ? events.update({ data, where: { id: byKey.id } })
        : null;
    }

    const sameDay = await events.findMany({
      where: { ex_date: exDate, market: row.market, ticker: row.ticker },
    });
    const lower = sameDay.find(
      (event) => priorityOf(row.market, event.source) < priorityOf(row.market, row.source),
    );

    if (lower) {
      return events.update({ data: { ...data, event_key: row.eventKey }, where: { id: lower.id } });
    }

    if (sameDay.some((event) => event.source !== row.source)) {
      return null;
    }

    return events.create({ data: { ...data, event_key: row.eventKey } });
  }

  async upsertEvents(rows: IncomeEventUpsert[]): Promise<InvestmentIncomeEvent[]> {
    const events: InvestmentIncomeEvent[] = [];

    for (const row of rows) {
      const saved = await this.upsertEvent(row);

      if (saved) {
        events.push(saved);
      }
    }

    return events;
  }

  async writeIncome(params: WriteIncomeParams): Promise<string> {
    return this.db.runInTransaction(async () =>
      writeIncomeIn(this.db.client, params, this.reinvestmentSync),
    );
  }
}

// fix-8: the events a pending suggestion may show: payment date today or later (São Paulo market date).
export function toLinkedRow(
  row: { account_id: null | string; type: string; value: number } | null,
): LinkedRow | undefined {
  if (!row || !row.account_id) {
    return undefined;
  }

  return {
    accountId: row.account_id,
    type: row.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
    value: row.value,
  };
}
export async function writeIncomeIn(
  tx: Prisma.TransactionClient,
  params: WriteIncomeParams,
  reinvestmentSync?: IReinvestmentSync,
): Promise<string> {
  const assetOwner = await lockAsset(tx, params.assetId);

  const existing = params.incomeId
    ? await tx.investmentIncome.findUnique({
        include: {
          asset: { select: { owner: true, owner_id: true } },
          transaction: { select: LINKED_SELECT },
        },
        where: { id: params.incomeId },
      })
    : null;

  if (params.incomeId && !existing) {
    throw new NotFoundException('Income not found');
  }

  await lockAccounts(
    tx,
    [existing?.transaction?.account_id, params.accountId].filter((id): id is string => !!id),
  );

  const fields = {
    amount_per_unit: params.amountPerUnit,
    ex_date: params.exDate ? InvestmentMapper.fromCalendarDate(params.exDate) : null,
    net_amount: params.netAmount,
    notes: params.notes,
    payment_date: InvestmentMapper.fromCalendarDate(params.paymentDate),
    quantity: params.quantity,
    received: params.paid,
    type: params.type,
  };
  const before = existing?.transaction?.paid ? toLinkedRow(existing.transaction) : undefined;
  let transactionId = existing?.transaction_id ?? null;
  let after: LinkedRow | undefined;

  if (params.withFinance && params.accountId && params.categoryId) {
    const account = await tx.financialAccount.findUnique({
      select: { owner: true, owner_id: true },
      where: { id: params.accountId },
    });

    if (!account) {
      throw new NotFoundException('Account not found');
    }

    const row = {
      account_id: params.accountId,
      category_id: params.categoryId,
      currency: params.currency,
      date: InvestmentMapper.fromCalendarDate(params.paymentDate),
      description: params.assetLabel,
      external_lock: 'INVESTMENT',
      notes: params.notes,
      owner: account.owner,
      owner_id: account.owner_id,
      paid: params.paid,
      type: 'INCOME',
      value: params.netAmount,
    } as const;

    if (transactionId) {
      await tx.financialTransaction.update({ data: row, where: { id: transactionId } });
    } else {
      transactionId = (await tx.financialTransaction.create({ data: row })).id;
    }

    after = params.paid
      ? { accountId: params.accountId, type: 'INCOME' as const, value: params.netAmount }
      : undefined;
  } else if (transactionId) {
    // Spec 115 FR 4: `true -> false` removes the linked row; the ledger is adjusted below when it was paid.
    await tx.financialTransaction.delete({ where: { id: transactionId } });
    transactionId = null;
  }

  const income = existing
    ? await tx.investmentIncome.update({
        data: { ...fields, transaction_id: transactionId },
        where: { id: existing.id },
      })
    : await tx.investmentIncome.create({
        data: {
          ...fields,
          asset_id: params.assetId,
          created_by: params.createdBy,
          currency: params.currency,
          suggestion_id: params.suggestionId ?? null,
          transaction_id: transactionId,
        },
      });

  if (!existing && params.suggestionId) {
    await tx.investmentIncomeSuggestion.update({
      data: { decided_at: new Date(), decided_by: params.createdBy, status: 'APPROVED' },
      where: { id: params.suggestionId },
    });
  }

  // Only a received row moves the ledger (spec 033): the reversal of the old one, then the new one.
  await applyDeltas(tx, ledgerDeltasFor(before, after));

  // Spec 165 FR 15: recalculation of the affected months (old and new when a received income moves) inside this tx.
  const refs: ReinvestmentMonthRef[] = [];

  if (existing?.received && existing.payment_date && existing.asset) {
    refs.push({
      month: InvestmentMapper.toCalendarDate(existing.payment_date).slice(0, 7),
      owner: lockedOwnerOf(existing.asset),
    });
  }
  if (params.paid && assetOwner) {
    refs.push({ month: params.paymentDate.slice(0, 7), owner: assetOwner });
  }

  await syncReinvestmentMonths(reinvestmentSync, { actorUserId: params.createdBy, refs });

  return income.id;
}

function upcomingEvent(today: string): { payment_date: { gte: Date } } {
  return { payment_date: { gte: InvestmentMapper.fromCalendarDate(today) } };
}
