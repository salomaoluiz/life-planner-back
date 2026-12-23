import { Inject, Injectable } from '@nestjs/common';

import { FinancingMapper } from '@finance/data/datasource/mapper/FinancingMapper';
import {
  FinancingFeeInput,
  IFinanceFinancingDatasource,
} from '@finance/data/repository/datasource/IFinanceFinancingDatasource';
import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  CreateFinancingEventRepositoryParams,
  CreateFinancingRepositoryParams,
  FinancingLookup,
  FinancingPaymentRow,
  IFinanceFinancingRepository,
  UpdateFinancingRepositoryParams,
} from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

function toBigInt(value: null | number | undefined): bigint | null | undefined {
  return value === undefined || value === null ? value : BigInt(value);
}
function toDate(month: string): Date {
  return new Date(`${month.length === 7 ? `${month}-01` : month}T00:00:00.000Z`);
}
function toFees(fees: { amount: number; name: string }[]): FinancingFeeInput[] {
  return fees.map((fee, position) => ({ amount: fee.amount, name: fee.name, position }));
}

@Injectable()
export class FinanceFinancingRepository implements IFinanceFinancingRepository {
  constructor(
    @Inject('IFinanceFinancingDatasource')
    private readonly datasource: IFinanceFinancingDatasource,
  ) {}

  async countFinancingsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number> {
    return this.datasource.count(access.owner, access.ownerId);
  }

  async createFinancing(params: CreateFinancingRepositoryParams): Promise<FinancingEntity> {
    const row = await this.datasource.create({
      account_id: params.accountId,
      amortization_mode: params.amortizationMode,
      category_id: params.categoryId,
      color: params.color,
      created_by: params.createdBy,
      fees: toFees(params.fees),
      icon: params.icon,
      installment_amount: toBigInt(params.installmentAmount),
      installments: params.installments,
      name: params.name,
      notes: params.notes,
      owner: params.owner,
      owner_id: params.ownerId,
      payment_day: params.paymentDay,
      principal: BigInt(params.principal),
      rate_unit: params.rateUnit,
      rate_value: params.rateValue,
      start_month: toDate(params.startMonth),
      term_kind: params.termKind,
    });

    return FinancingMapper.toDomain(row);
  }

  async createFinancingEvent(
    params: CreateFinancingEventRepositoryParams,
  ): Promise<FinancingEventEntity> {
    const row = await this.datasource.createEvent({
      balance:
        params.balance === undefined || params.balance === null ? null : BigInt(params.balance),
      created_by: params.createdBy,
      date: toDate(params.date),
      financing_id: params.financingId,
      installment_amount: toBigInt(params.installmentAmount),
      installments: params.installments,
      kind: params.kind,
      mode: params.mode,
      transaction_id: params.transactionId,
    });

    return FinancingMapper.eventToDomain(row);
  }

  async deleteFinancing(id: string): Promise<void> {
    await this.datasource.deleteById(id);
  }

  async deleteFinancingEvent(id: string): Promise<void> {
    await this.datasource.deleteEvent(id);
  }

  async deleteFinancingsByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<number> {
    return this.datasource.deleteByOwner(access.owner, access.ownerId);
  }

  async findActiveFinancings(): Promise<FinancingEntity[]> {
    const rows = await this.datasource.findActive();

    return rows.map((row) => FinancingMapper.toDomain(row));
  }

  async findFinancingById(id: string): Promise<FinancingEntity | undefined> {
    const row = await this.datasource.findById(id);

    return row ? FinancingMapper.toDomain(row) : undefined;
  }

  async findFinancingEventById(id: string): Promise<FinancingEventEntity | undefined> {
    const row = await this.datasource.findEventById(id);

    return row ? FinancingMapper.eventToDomain(row) : undefined;
  }

  async findFinancingEvents(financingIds: string[]): Promise<FinancingEventEntity[]> {
    const rows = await this.datasource.findEvents(financingIds);

    return rows.map((row) => FinancingMapper.eventToDomain(row));
  }

  async findFinancingIdOfTransaction(transactionId: string): Promise<null | string> {
    return this.datasource.findTransactionFinancingId(transactionId);
  }

  async findFinancingLookups(ids: string[]): Promise<FinancingLookup[]> {
    const rows = await this.datasource.findLookups(ids);

    return rows.map((row) => ({
      color: row.color,
      icon: row.icon,
      id: row.id,
      name: row.name,
      owner: OwnerType[row.owner as keyof typeof OwnerType],
      ownerId: row.owner_id,
    }));
  }

  async findFinancingPayments(financingIds: string[]): Promise<FinancingPaymentRow[]> {
    const rows = await this.datasource.findPayments(financingIds);

    return rows.map((row) => FinancingMapper.paymentToDomain(row));
  }

  async findFinancingsByOwners(owners: OwnerAccess[]): Promise<FinancingEntity[]> {
    const rows = await this.datasource.findByOwners(
      owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })),
    );

    return rows.map((row) => FinancingMapper.toDomain(row));
  }

  async unlinkTransactionFromFinancing(transactionId: string): Promise<void> {
    await this.datasource.unlinkTransaction(transactionId);
  }

  async updateFinancing(
    id: string,
    params: UpdateFinancingRepositoryParams,
  ): Promise<FinancingEntity> {
    const row = await this.datasource.update(id, {
      account_id: params.accountId,
      amortization_mode: params.amortizationMode,
      archived_at: params.archivedAt,
      category_id: params.categoryId,
      color: params.color,
      fees: params.fees === undefined ? undefined : toFees(params.fees),
      icon: params.icon,
      installment_amount: toBigInt(params.installmentAmount),
      installments: params.installments,
      name: params.name,
      notes: params.notes,
      payment_day: params.paymentDay,
      principal: params.principal === undefined ? undefined : BigInt(params.principal),
      rate_unit: params.rateUnit,
      rate_value: params.rateValue,
      start_month: params.startMonth === undefined ? undefined : toDate(params.startMonth),
      term_kind: params.termKind,
    });

    return FinancingMapper.toDomain(row);
  }
}
