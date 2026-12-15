import { Inject, Injectable } from '@nestjs/common';

import { FinanceSettlementDatasource } from '@finance/data/datasource/FinanceSettlementDatasource';
import { toCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import { SettlementDirection } from '@finance/domain/entity/SettlementRow';
import { SystemCategoryKey } from '@finance/domain/enum';
import {
  CreateSettlementRowParams,
  FindSettlementCandidatesParams,
  IFinanceSettlementRepository,
} from '@finance/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class FinanceSettlementRepository implements IFinanceSettlementRepository {
  constructor(
    @Inject('IFinanceSettlementDatasource')
    private readonly datasource: FinanceSettlementDatasource,
  ) {}

  async createRow(params: CreateSettlementRowParams): Promise<string> {
    return this.datasource.createRow(params);
  }

  async deleteRow(id: string): Promise<void> {
    await this.datasource.deleteRow(id);
  }

  async findAccount(id: string) {
    const row = await this.datasource.findAccount(id);

    return row
      ? {
          archived: row.status !== 'ACTIVE',
          currency: row.currency,
          id: row.id,
          name: row.name,
          owner: row.owner as OwnerType,
          ownerId: row.owner_id,
        }
      : null;
  }

  async findCandidates(params: FindSettlementCandidatesParams) {
    const rows = await this.datasource.findCandidates({
      ...params,
      owners: params.owners.map((owner) => ({ owner: owner.owner, ownerId: owner.ownerId })),
    });

    return rows.map((row) => ({
      accountId: row.account_id ?? '',
      accountName: row.account?.name ?? '',
      categoryId: row.category_id,
      categoryName: row.category.name,
      date: toCalendarDate(row.date),
      description: row.description,
      id: row.id,
      value: row.value,
    }));
  }

  async findLinkFacts(id: string) {
    const found = await this.datasource.findLinkFacts(id);

    if (!found) {
      return null;
    }

    const { row } = found;

    return {
      accountId: row.account_id,
      alreadySettlement: found.settlement || row.external_lock === 'TRIP_SETTLEMENT',
      cardRow: row.credit_card_id !== null,
      categoryId: row.category_id,
      currency: row.currency,
      date: toCalendarDate(row.date),
      externalLock: row.external_lock !== null && row.external_lock !== 'TRIP_SETTLEMENT',
      installment: row.installment_plan_id !== null,
      owner: row.owner as OwnerType,
      ownerId: row.owner_id,
      projected: row.projected,
      series: row.recurrence_id !== null,
      split: row.split_id !== null,
      stockPurchase: row.stock_purchase_id !== null,
      systemRow:
        row.category.system_key !== null &&
        row.category.system_key !== SystemCategoryKey.SPLIT_ADJUSTMENT,
      transfer: row.transfer_id !== null,
      tripId: row.trip_id,
      type: row.type,
      value: row.value,
    };
  }

  async findRow(id: string) {
    const row = await this.datasource.findRow(id);

    return row
      ? {
          accountId: row.account_id,
          accountName: row.account?.name ?? null,
          id: row.id,
          owner: row.owner as OwnerType,
          ownerId: row.owner_id,
        }
      : null;
  }

  async findRows(ids: string[]) {
    return (await this.datasource.findRows(ids)).map((row) => ({
      accountId: row.account_id,
      accountName: row.account?.name ?? null,
      id: row.id,
      owner: row.owner as OwnerType,
      ownerId: row.owner_id,
    }));
  }

  async linkRow(params: { direction: SettlementDirection; id: string; tripId: string }) {
    return this.datasource.linkRow(params);
  }

  async releaseRow(params: { id: string; previousCategoryId: null | string }): Promise<void> {
    await this.datasource.releaseRow(params);
  }

  async updateRow(
    id: string,
    params: { accountId: string; date: string; notes: null | string; value: number },
  ): Promise<void> {
    await this.datasource.updateRow(id, params);
  }
}
