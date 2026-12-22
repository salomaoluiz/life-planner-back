import { Injectable } from '@nestjs/common';

import { OwnerType } from '@db/client';
import {
  CreateFinancingDatasourceParams,
  CreateFinancingEventDatasourceParams,
  FinancingEventRow,
  FinancingLookupRow,
  FinancingOwnerRow,
  FinancingPaymentDatasourceRow,
  FinancingRow,
  IFinanceFinancingDatasource,
  UpdateFinancingDatasourceParams,
} from '@finance/data/repository/datasource/IFinanceFinancingDatasource';
import { Database } from '@shared/infra/db/Database';

const WITH_FEES = { fees: { orderBy: { position: 'asc' } } } as const;

// Spec 167: financings, fees and events. Fees are replaced as a whole by a nested write (one statement group).
@Injectable()
export class FinanceFinancingDatasource implements IFinanceFinancingDatasource {
  constructor(private readonly db: Database) {}

  async count(owner: OwnerType, ownerId: string): Promise<number> {
    return this.db.client.financialFinancing.count({ where: { owner, owner_id: ownerId } });
  }

  async create(params: CreateFinancingDatasourceParams): Promise<FinancingRow> {
    const { fees, ...rest } = params;

    return this.db.client.financialFinancing.create({
      data: { ...rest, fees: { create: fees } },
      include: WITH_FEES,
    });
  }

  async createEvent(params: CreateFinancingEventDatasourceParams): Promise<FinancingEventRow> {
    return this.db.client.financialFinancingEvent.create({ data: params });
  }

  async deleteById(id: string): Promise<void> {
    await this.db.client.financialFinancing.deleteMany({ where: { id } });
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    const result = await this.db.client.financialFinancing.deleteMany({
      where: { owner, owner_id: ownerId },
    });

    return result.count;
  }

  async deleteEvent(id: string): Promise<void> {
    await this.db.client.financialFinancingEvent.deleteMany({ where: { id } });
  }

  async findActive(): Promise<FinancingRow[]> {
    return this.db.client.financialFinancing.findMany({
      include: WITH_FEES,
      orderBy: { id: 'asc' },
      where: { archived_at: null },
    });
  }

  async findById(id: string): Promise<FinancingRow | null> {
    return this.db.client.financialFinancing.findUnique({ include: WITH_FEES, where: { id } });
  }

  async findByOwners(owners: FinancingOwnerRow[]): Promise<FinancingRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.financialFinancing.findMany({
      include: WITH_FEES,
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { OR: owners.map((row) => ({ owner: row.owner, owner_id: row.owner_id })) },
    });
  }

  async findEventById(id: string): Promise<FinancingEventRow | null> {
    return this.db.client.financialFinancingEvent.findUnique({ where: { id } });
  }

  async findEvents(financingIds: string[]): Promise<FinancingEventRow[]> {
    if (financingIds.length === 0) {
      return [];
    }

    return this.db.client.financialFinancingEvent.findMany({
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
      where: { financing_id: { in: financingIds } },
    });
  }

  async findLookups(ids: string[]): Promise<FinancingLookupRow[]> {
    if (ids.length === 0) {
      return [];
    }

    return this.db.client.financialFinancing.findMany({
      select: { color: true, icon: true, id: true, name: true, owner: true, owner_id: true },
      where: { id: { in: ids } },
    });
  }

  // FR 27: only paid expense rows in BRL count as payments.
  async findPayments(financingIds: string[]): Promise<FinancingPaymentDatasourceRow[]> {
    if (financingIds.length === 0) {
      return [];
    }

    return this.db.client.financialTransaction.findMany({
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
      select: {
        date: true,
        description: true,
        financing_event: { select: { id: true, mode: true } },
        financing_id: true,
        financing_month: true,
        id: true,
        value: true,
      },
      where: {
        currency: 'BRL',
        financing_id: { in: financingIds },
        paid: true,
        type: 'EXPENSE',
      },
    });
  }

  async findTransactionFinancingId(transactionId: string): Promise<null | string> {
    const row = await this.db.client.financialTransaction.findUnique({
      select: { financing_id: true },
      where: { id: transactionId },
    });

    return row?.financing_id ?? null;
  }

  async unlinkTransaction(transactionId: string): Promise<void> {
    await this.db.client.financialTransaction.updateMany({
      data: { financing_id: null, financing_month: null },
      where: { id: transactionId },
    });
  }

  async update(id: string, params: UpdateFinancingDatasourceParams): Promise<FinancingRow> {
    const { fees, ...rest } = params;

    return this.db.client.financialFinancing.update({
      data: { ...rest, ...(fees === undefined ? {} : { fees: { create: fees, deleteMany: {} } }) },
      include: WITH_FEES,
      where: { id },
    });
  }
}
