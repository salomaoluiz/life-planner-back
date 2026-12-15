import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { applyLedgerDeltas, lockAccounts } from '@finance/data/datasource/ledger';
import { SettlementDirection } from '@finance/domain/entity/SettlementRow';
import { SYSTEM_CATEGORY_IDS } from '@finance/domain/entity/SystemCategory';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';
import { ledgerDeltas } from '@finance/domain/service/LedgerBalance';
import { Database } from '@shared/infra/db/Database';

const FACTS_SELECT = {
  account_id: true,
  category: { select: { system_key: true } },
  category_id: true,
  credit_card_id: true,
  currency: true,
  date: true,
  external_lock: true,
  id: true,
  installment_plan_id: true,
  owner: true,
  owner_id: true,
  projected: true,
  recurrence_id: true,
  split_id: true,
  stock_purchase_id: true,
  transfer_id: true,
  trip_id: true,
  type: true,
  value: true,
} as const;
const LOCK = 'TRIP_SETTLEMENT' as const;

function categoryOf(direction: SettlementDirection): string {
  return SYSTEM_CATEGORY_IDS[
    direction === SettlementDirection.IN
      ? SystemCategoryKey.TRIP_SETTLEMENT_IN
      : SystemCategoryKey.TRIP_SETTLEMENT_OUT
  ];
}
function day(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

// Spec 160: the finance rows a settlement writes or links. Every method joins the ambient transaction of the trip
// write (`Database.runInTransaction`); the ledger moves with the row like any paid account row (spec 033).
@Injectable()
export class FinanceSettlementDatasource {
  constructor(private readonly db: Database) {}

  async createRow(params: {
    accountId: string;
    date: string;
    description: string;
    direction: SettlementDirection;
    notes: null | string;
    tripId: string;
    value: number;
  }): Promise<string> {
    return this.db.client.$transaction(async (tx) => {
      await lockAccounts(tx, [params.accountId]);

      const account = await tx.financialAccount.findUniqueOrThrow({
        select: { currency: true, owner: true, owner_id: true },
        where: { id: params.accountId },
      });
      const type =
        params.direction === SettlementDirection.IN
          ? TransactionType.INCOME
          : TransactionType.EXPENSE;
      const row = await tx.financialTransaction.create({
        data: {
          account_id: params.accountId,
          category_id: categoryOf(params.direction),
          currency: account.currency,
          date: day(params.date),
          description: params.description,
          external_lock: LOCK,
          notes: params.notes,
          owner: account.owner,
          owner_id: account.owner_id,
          paid: true,
          trip_id: params.tripId,
          type,
          value: params.value,
        },
      });

      await applyLedgerDeltas(
        tx,
        ledgerDeltas(undefined, {
          accountId: params.accountId,
          paid: true,
          type,
          value: params.value,
        }),
      );

      return row.id;
    });
  }

  async deleteRow(id: string): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const row = await tx.financialTransaction.findUnique({
        select: { account_id: true, paid: true, type: true, value: true },
        where: { id },
      });

      if (!row) {
        return;
      }

      await lockAccounts(tx, row.account_id ? [row.account_id] : []);
      await tx.financialTransaction.delete({ where: { id } });
      await applyLedgerDeltas(
        tx,
        ledgerDeltas(
          {
            accountId: row.account_id,
            paid: row.paid ?? false,
            type: row.type as TransactionType,
            value: row.value,
          },
          undefined,
        ),
      );
    });
  }

  async findAccount(id: string) {
    return this.db.client.financialAccount.findUnique({
      select: { currency: true, id: true, name: true, owner: true, owner_id: true, status: true },
      where: { id },
    });
  }

  async findCandidates(params: {
    currency: string;
    direction: SettlementDirection;
    from: string;
    limit: number;
    owners: { owner: 'FAMILY' | 'USER'; ownerId: string }[];
    to: string;
    tripId: string;
  }) {
    if (params.owners.length === 0) {
      return [];
    }

    return this.db.client.financialTransaction.findMany({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      select: {
        account: { select: { name: true } },
        account_id: true,
        category: { select: { name: true } },
        category_id: true,
        date: true,
        description: true,
        id: true,
        value: true,
      },
      take: params.limit,
      where: {
        account_id: { not: null },
        AND: [
          { OR: [{ trip_id: null }, { trip_id: params.tripId }] },
          { category: { system_key: null } },
        ],
        credit_card_id: null,
        currency: params.currency,
        date: { gte: day(params.from), lte: day(params.to) },
        external_lock: null,
        installment_plan_id: null,
        OR: params.owners.map((owner) => ({ owner: owner.owner, owner_id: owner.ownerId })),
        projected: false,
        recurrence_id: null,
        split_id: null,
        stock_purchase_id: null,
        transfer_id: null,
        type:
          params.direction === SettlementDirection.IN
            ? TransactionType.INCOME
            : TransactionType.EXPENSE,
      } satisfies Prisma.FinancialTransactionWhereInput,
    });
  }

  async findLinkFacts(id: string) {
    const [row, settlement] = await Promise.all([
      this.db.client.financialTransaction.findUnique({ select: FACTS_SELECT, where: { id } }),
      this.db.client.tripSettlement.findFirst({
        select: { id: true },
        where: { transaction_id: id },
      }),
    ]);

    return row ? { row, settlement: settlement !== null } : null;
  }

  async findRow(id: string) {
    return this.db.client.financialTransaction.findUnique({
      select: {
        account: { select: { name: true } },
        account_id: true,
        id: true,
        owner: true,
        owner_id: true,
      },
      where: { id },
    });
  }

  async findRows(ids: string[]) {
    if (ids.length === 0) {
      return [];
    }

    return this.db.client.financialTransaction.findMany({
      select: {
        account: { select: { name: true } },
        account_id: true,
        id: true,
        owner: true,
        owner_id: true,
      },
      where: { id: { in: ids } },
    });
  }

  async linkRow(params: { direction: SettlementDirection; id: string; tripId: string }) {
    return this.db.client.$transaction(async (tx) => {
      const row = await tx.financialTransaction.findUniqueOrThrow({
        select: { category_id: true },
        where: { id: params.id },
      });

      await tx.financialTransaction.update({
        data: {
          category_id: categoryOf(params.direction),
          external_lock: LOCK,
          trip_id: params.tripId,
        },
        where: { id: params.id },
      });

      return { previousCategoryId: row.category_id };
    });
  }

  async releaseRow(params: { id: string; previousCategoryId: null | string }): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const usable = params.previousCategoryId
        ? await tx.financialCategory.findFirst({
            select: { id: true },
            where: { id: params.previousCategoryId, status: 'ACTIVE' },
          })
        : null;

      await tx.financialTransaction.update({
        data: { external_lock: null, ...(usable ? { category_id: usable.id } : {}) },
        where: { id: params.id },
      });
    });
  }

  async updateRow(
    id: string,
    params: { accountId: string; date: string; notes: null | string; value: number },
  ): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const before = await tx.financialTransaction.findUniqueOrThrow({
        select: { account_id: true, paid: true, type: true, value: true },
        where: { id },
      });

      await lockAccounts(tx, [params.accountId, ...(before.account_id ? [before.account_id] : [])]);

      const account = await tx.financialAccount.findUniqueOrThrow({
        select: { currency: true, owner: true, owner_id: true },
        where: { id: params.accountId },
      });

      await tx.financialTransaction.update({
        data: {
          account_id: params.accountId,
          currency: account.currency,
          date: day(params.date),
          notes: params.notes,
          owner: account.owner,
          owner_id: account.owner_id,
          value: params.value,
        },
        where: { id },
      });
      await applyLedgerDeltas(
        tx,
        ledgerDeltas(
          {
            accountId: before.account_id,
            paid: before.paid ?? false,
            type: before.type as TransactionType,
            value: before.value,
          },
          {
            accountId: params.accountId,
            paid: before.paid ?? false,
            type: before.type as TransactionType,
            value: params.value,
          },
        ),
      );
    });
  }
}
