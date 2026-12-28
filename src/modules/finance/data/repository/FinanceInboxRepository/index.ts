import { Inject, Injectable } from '@nestjs/common';

import { fromCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import { FinanceInboxMapper } from '@finance/data/datasource/mapper/FinanceInboxMapper';
import { ReinvestmentSettingsMapper } from '@finance/data/datasource/mapper/ReinvestmentSettingsMapper';
import { IFinanceInboxDatasource } from '@finance/data/repository/datasource/IFinanceInboxDatasource';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinanceInboxStatus } from '@finance/domain/enum';
import {
  CreateInboxItemRepositoryParams,
  FindReinvestmentMonthRepositoryParams,
  IFinanceInboxRepository,
  RecentApiItemRepositoryParams,
  ReinvestmentSyncState,
  UpdateInboxItemRepositoryParams,
} from '@finance/domain/repository';

function toOwnerRow(access: Pick<OwnerAccess, 'owner' | 'ownerId'>) {
  return { owner: access.owner, owner_id: access.ownerId };
}

@Injectable()
export class FinanceInboxRepository implements IFinanceInboxRepository {
  constructor(
    @Inject('IFinanceInboxDatasource')
    private readonly inboxDatasource: IFinanceInboxDatasource,
  ) {}

  async countOpenInboxItems(owners: OwnerAccess[]): Promise<number> {
    return this.inboxDatasource.countOpen(owners.map(toOwnerRow));
  }

  async createInboxItem(params: CreateInboxItemRepositoryParams): Promise<FinanceInboxItemEntity> {
    const row = await this.inboxDatasource.create({
      account_id: params.accountId,
      amount: params.amount,
      asset_id: params.assetId,
      category_id: params.categoryId,
      created_by: params.createdBy,
      credit_card_id: params.creditCardId,
      currency: params.currency,
      date: fromCalendarDate(params.date),
      dedup_key: params.dedupKey,
      description: params.description,
      financing_id: params.financingId,
      goal_id: params.goalId,
      kind: params.kind,
      missing_fx_count: params.missingFxCount,
      month: params.month ? fromCalendarDate(params.month) : null,
      owner: params.owner,
      owner_id: params.ownerId,
      source: params.source,
      source_text: params.sourceText,
      to_account_id: params.toAccountId,
      token_id: params.tokenId,
    });

    return FinanceInboxMapper.toDomain(row);
  }

  async deleteClosedInboxItems(before: Date): Promise<number> {
    return this.inboxDatasource.deleteClosed(before);
  }

  async deleteInboxItem(id: string): Promise<void> {
    await this.inboxDatasource.deleteById(id);
  }

  async deleteOpenGoalItemsBefore(month: string, goalIds?: string[]): Promise<number> {
    return this.inboxDatasource.deleteOpenGoalBefore(fromCalendarDate(month), goalIds);
  }

  async findFinancingItems(
    financingIds: string[],
    month: string,
  ): Promise<FinanceInboxItemEntity[]> {
    const rows = await this.inboxDatasource.findFinancingMonth(
      financingIds,
      fromCalendarDate(month),
    );

    return rows.map((row) => FinanceInboxMapper.toDomain(row));
  }

  async findGoalItems(goalIds: string[], month: string): Promise<FinanceInboxItemEntity[]> {
    const rows = await this.inboxDatasource.findGoalMonth(goalIds, fromCalendarDate(month));

    return rows.map((row) => FinanceInboxMapper.toDomain(row));
  }

  async findInboxItemById(id: string): Promise<FinanceInboxItemEntity | undefined> {
    const row = await this.inboxDatasource.findById(id);

    return row ? FinanceInboxMapper.toDomain(row) : undefined;
  }

  async findOpenInboxItems(owners: OwnerAccess[]): Promise<FinanceInboxItemEntity[]> {
    const rows = await this.inboxDatasource.findOpen(owners.map(toOwnerRow));

    return rows.map((row) => FinanceInboxMapper.toDomain(row));
  }

  async findRecentApiItem(
    params: RecentApiItemRepositoryParams,
  ): Promise<FinanceInboxItemEntity | undefined> {
    const row = await this.inboxDatasource.findRecentApiItem({
      dedup_key: params.dedupKey,
      since: params.since,
      token_id: params.tokenId,
    });

    return row ? FinanceInboxMapper.toDomain(row) : undefined;
  }

  async findReinvestmentForSync(
    params: FindReinvestmentMonthRepositoryParams,
  ): Promise<ReinvestmentSyncState> {
    const rows = await this.inboxDatasource.findReinvestmentForSync({
      month: fromCalendarDate(params.month),
      owner: params.owner,
      owner_id: params.ownerId,
    });
    const first = rows[0];

    if (!first) {
      return { items: [], settings: undefined };
    }

    return {
      items: rows.flatMap((row) =>
        row.id !== null
          ? [
              {
                amount: row.amount ?? 0,
                discardedAmount: row.discarded_amount,
                id: row.id,
                status: FinanceInboxStatus[row.status as keyof typeof FinanceInboxStatus],
              },
            ]
          : [],
      ),
      settings: ReinvestmentSettingsMapper.toDomain({
        account_id: first.settings_account_id,
        category_id: first.settings_category_id,
        enabled: first.settings_enabled,
        owner: params.owner,
        owner_id: params.ownerId,
        updated_at: first.settings_updated_at,
      }),
    };
  }

  async findReinvestmentItems(
    owners: OwnerAccess[],
    month: string,
  ): Promise<FinanceInboxItemEntity[]> {
    const rows = await this.inboxDatasource.findReinvestmentMonthByOwners(
      owners.map(toOwnerRow),
      fromCalendarDate(month),
    );

    return rows.map((row) => FinanceInboxMapper.toDomain(row));
  }

  async findReinvestmentMonthItems(
    params: FindReinvestmentMonthRepositoryParams,
  ): Promise<FinanceInboxItemEntity[]> {
    const rows = await this.inboxDatasource.findReinvestmentMonth({
      month: fromCalendarDate(params.month),
      owner: params.owner,
      owner_id: params.ownerId,
    });

    return rows.map((row) => FinanceInboxMapper.toDomain(row));
  }

  async updateInboxItem(
    id: string,
    params: UpdateInboxItemRepositoryParams,
  ): Promise<FinanceInboxItemEntity> {
    const row = await this.inboxDatasource.update(id, {
      account_id: params.accountId,
      amount: params.amount,
      asset_id: params.assetId,
      category_id: params.categoryId,
      credit_card_id: params.creditCardId,
      date: params.date ? fromCalendarDate(params.date) : undefined,
      description: params.description,
      discarded_amount: params.discardedAmount,
      discarded_at: params.discardedAt,
      discarded_by: params.discardedBy,
      kind: params.kind,
      missing_fx_count: params.missingFxCount,
      recorded_at: params.recordedAt,
      recorded_by: params.recordedBy,
      source_text: params.sourceText,
      status: params.status,
      to_account_id: params.toAccountId,
      transaction_id: params.transactionId,
    });

    return FinanceInboxMapper.toDomain(row);
  }
}
