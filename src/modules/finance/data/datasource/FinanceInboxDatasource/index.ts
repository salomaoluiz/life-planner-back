import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import {
  CreateInboxItemDatasourceParams,
  FindReinvestmentMonthDatasourceParams,
  IFinanceInboxDatasource,
  InboxOwnerRow,
  RecentApiItemDatasourceParams,
  ReinvestmentForSyncRow,
  UpdateInboxItemDatasourceParams,
} from '@finance/data/repository/datasource/IFinanceInboxDatasource';
import { Database } from '@shared/infra/db/Database';

const WITH_TOKEN = { token: { select: { name: true } } } as const;

function ownerWhere(owners: InboxOwnerRow[]) {
  return {
    OR: owners.map((row) => ({ owner: row.owner, owner_id: row.owner_id })),
  };
}

// Spec 165: the "To record" inbox table. Reads join the token name in the same statement (one-query budget).
@Injectable()
export class FinanceInboxDatasource implements IFinanceInboxDatasource {
  constructor(private readonly db: Database) {}

  async countOpen(owners: InboxOwnerRow[]): Promise<number> {
    if (owners.length === 0) {
      return 0;
    }

    return this.db.client.financeInboxItem.count({
      where: { ...ownerWhere(owners), status: 'OPEN' },
    });
  }

  async create(params: CreateInboxItemDatasourceParams) {
    return this.db.client.financeInboxItem.create({
      data: params,
      include: WITH_TOKEN,
      relationLoadStrategy: 'join',
    });
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.financeInboxItem.deleteMany({ where: { id } });
  }

  async deleteClosed(before: Date): Promise<number> {
    const result = await this.db.client.financeInboxItem.deleteMany({
      where: {
        OR: [
          { discarded_at: { lt: before }, status: 'DISCARDED' },
          { recorded_at: { lt: before }, status: 'RECORDED' },
        ],
      },
    });

    return result.count;
  }

  async deleteOpenGoalBefore(month: Date, goalIds?: string[]): Promise<number> {
    if (goalIds && goalIds.length === 0) {
      return 0;
    }

    const result = await this.db.client.financeInboxItem.deleteMany({
      where: {
        ...(goalIds ? { goal_id: { in: goalIds } } : {}),
        month: { lt: month },
        source: 'GOAL',
        status: 'OPEN',
      },
    });

    return result.count;
  }

  async findById(id: string) {
    return this.db.client.financeInboxItem.findUnique({
      include: WITH_TOKEN,
      relationLoadStrategy: 'join',
      where: { id },
    });
  }

  async findFinancingMonth(financingIds: string[], month: Date) {
    if (financingIds.length === 0) {
      return [];
    }

    return this.db.client.financeInboxItem.findMany({
      include: WITH_TOKEN,
      relationLoadStrategy: 'join',
      where: { financing_id: { in: financingIds }, month, source: 'FINANCING' },
    });
  }

  async findGoalMonth(goalIds: string[], month: Date) {
    if (goalIds.length === 0) {
      return [];
    }

    return this.db.client.financeInboxItem.findMany({
      include: WITH_TOKEN,
      relationLoadStrategy: 'join',
      where: { goal_id: { in: goalIds }, month, source: 'GOAL' },
    });
  }

  async findOpen(owners: InboxOwnerRow[]) {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.financeInboxItem.findMany({
      include: WITH_TOKEN,
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: { ...ownerWhere(owners), status: 'OPEN' },
    });
  }

  async findRecentApiItem(params: RecentApiItemDatasourceParams) {
    return this.db.client.financeInboxItem.findFirst({
      include: WITH_TOKEN,
      orderBy: { created_at: 'desc' },
      relationLoadStrategy: 'join',
      where: {
        created_at: { gte: params.since },
        dedup_key: params.dedup_key,
        token_id: params.token_id,
      },
    });
  }

  async findReinvestmentMonth(params: FindReinvestmentMonthDatasourceParams) {
    return this.db.client.financeInboxItem.findMany({
      include: WITH_TOKEN,
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: {
        month: params.month,
        owner: params.owner,
        owner_id: params.owner_id,
        source: 'REINVESTMENT',
      },
    });
  }

  async findReinvestmentMonthByOwners(owners: InboxOwnerRow[], month: Date) {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.financeInboxItem.findMany({
      include: WITH_TOKEN,
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      relationLoadStrategy: 'join',
      where: { ...ownerWhere(owners), month, source: 'REINVESTMENT' },
    });
  }

  // Spec 165 FR 15: one statement locks the settings row (serializing concurrent syncs of the owner) and reads the
  // REINVESTMENT items of that month. No settings row = reinvestment off, no lock needed.
  async findReinvestmentForSync(
    params: FindReinvestmentMonthDatasourceParams,
  ): Promise<ReinvestmentForSyncRow[]> {
    return this.db.client.$queryRaw<ReinvestmentForSyncRow[]>(
      Prisma.sql`
        SELECT s."enabled" AS "settings_enabled",
          s."category_id" AS "settings_category_id",
          s."account_id" AS "settings_account_id",
          s."updated_at" AS "settings_updated_at",
          i."id" AS "id",
          i."status"::text AS "status",
          i."amount" AS "amount",
          i."discarded_amount" AS "discarded_amount"
        FROM "investment_reinvestment_settings" s
        LEFT JOIN "finance_inbox_items" i
          ON i."owner" = s."owner" AND i."owner_id" = s."owner_id"
          AND i."source" = 'REINVESTMENT' AND i."month" = ${params.month}::date
        WHERE s."owner" = ${params.owner}::"OwnerType" AND s."owner_id" = ${params.owner_id}
        FOR UPDATE OF s`,
    );
  }

  async update(id: string, params: UpdateInboxItemDatasourceParams) {
    return this.db.client.financeInboxItem.update({
      data: params,
      include: WITH_TOKEN,
      relationLoadStrategy: 'join',
      where: { id },
    });
  }
}
