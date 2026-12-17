import { Injectable } from '@nestjs/common';

import {
  CreateInboxItemDatasourceParams,
  FindReinvestmentMonthDatasourceParams,
  IFinanceInboxDatasource,
  InboxOwnerRow,
  RecentApiItemDatasourceParams,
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

  async findById(id: string) {
    return this.db.client.financeInboxItem.findUnique({
      include: WITH_TOKEN,
      relationLoadStrategy: 'join',
      where: { id },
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

  async update(id: string, params: UpdateInboxItemDatasourceParams) {
    return this.db.client.financeInboxItem.update({
      data: params,
      include: WITH_TOKEN,
      relationLoadStrategy: 'join',
      where: { id },
    });
  }
}
