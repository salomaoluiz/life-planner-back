import { Inject, Injectable } from '@nestjs/common';

import { FinanceAccountMapper } from '@finance/data/datasource/mapper/FinanceAccountMapper';
import { IFinanceAccountDatasource } from '@finance/data/repository/datasource/IFinanceAccountDatasource';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  CreateAccountRepositoryParams,
  FindPaidInflowsRepositoryParams,
  FindPaidSumsFromRepositoryParams,
  FindUnpaidSumsRepositoryParams,
  FindUnpaidSumsUntilRepositoryParams,
  IFinanceAccountRepository,
  UpdateAccountRepositoryParams,
} from '@finance/domain/repository';
import { endOfMonth, UnpaidSums } from '@finance/domain/service/AccountBalance';
import { DatedAmount } from '@finance/domain/service/DailyBalance';

@Injectable()
export class FinanceAccountRepository implements IFinanceAccountRepository {
  constructor(
    @Inject('IFinanceAccountDatasource')
    private readonly accountDatasource: IFinanceAccountDatasource,
  ) {}

  async createAccount(params: CreateAccountRepositoryParams): Promise<AccountEntity> {
    const result = await this.accountDatasource.create({
      currency: params.currency,
      icon: params.icon,
      initial_balance: params.initialBalance,
      ledger_balance: params.initialBalance,
      name: params.name,
      owner: params.owner,
      owner_id: params.ownerId,
      status: params.status,
      type: params.type,
    });

    return FinanceAccountMapper.toDomain(result);
  }

  async deleteAccount(id: string): Promise<void> {
    await this.accountDatasource.delete(id);
  }

  async existsByOwner(access: OwnerAccess): Promise<boolean> {
    return this.accountDatasource.exists({ owner: access.owner, owner_id: access.ownerId });
  }

  async findAccountById(id: string): Promise<AccountEntity | undefined> {
    const result = await this.accountDatasource.findById(id);

    return result ? FinanceAccountMapper.toDomain(result) : undefined;
  }

  async findAccounts(owners: OwnerAccess[]): Promise<AccountEntity[]> {
    const result = await this.accountDatasource.findByOwners(owners);

    return result.map((row) => FinanceAccountMapper.toDomain(row));
  }

  async findAccountsByIds(ids: string[]): Promise<AccountEntity[]> {
    const result = await this.accountDatasource.findByIds(ids);

    return result.map((row) => FinanceAccountMapper.toDomain(row));
  }

  async findPaidInflows(
    params: FindPaidInflowsRepositoryParams,
  ): Promise<{ accountId: string; amount: number }[]> {
    const rows = await this.accountDatasource.findPaidInflows({
      account_ids: params.accountIds,
      from: params.from,
      to: params.to,
    });

    return rows.map((row) => ({ accountId: row.account_id, amount: row.amount }));
  }

  async findPaidSumsFrom(params: FindPaidSumsFromRepositoryParams): Promise<DatedAmount[]> {
    const rows = await this.accountDatasource.findPaidSumsFrom({
      account_ids: params.accountIds,
      from: params.from,
    });

    return rows.map((row) => ({ accountId: row.account_id, amount: row.amount, date: row.date }));
  }

  async findPaidTransferInflows(
    params: FindPaidInflowsRepositoryParams,
  ): Promise<{ accountId: string; amount: number; fromAccountId: null | string }[]> {
    const rows = await this.accountDatasource.findPaidTransferInflows({
      account_ids: params.accountIds,
      from: params.from,
      to: params.to,
    });

    return rows.map((row) => ({
      accountId: row.account_id,
      amount: row.amount,
      fromAccountId: row.from_account_id,
    }));
  }

  async findUnpaidSums(params: FindUnpaidSumsRepositoryParams): Promise<UnpaidSums[]> {
    const rows = await this.accountDatasource.findUnpaidSums({
      account_ids: params.accountIds,
      end_of_month: endOfMonth(params.today),
    });

    return rows.map((row) => ({
      accountId: row.account_id,
      dueByEndOfMonth: row.due_by_end_of_month,
    }));
  }

  async findUnpaidSumsUntil(params: FindUnpaidSumsUntilRepositoryParams): Promise<DatedAmount[]> {
    const rows = await this.accountDatasource.findUnpaidSumsUntil({
      account_ids: params.accountIds,
      to: params.to,
    });

    return rows.map((row) => ({ accountId: row.account_id, amount: row.amount, date: row.date }));
  }

  async updateAccount(params: UpdateAccountRepositoryParams): Promise<AccountEntity> {
    const result = await this.accountDatasource.update({
      archived_at: params.archivedAt,
      clear_favorites: params.clearFavorites,
      icon: params.icon,
      id: params.id,
      name: params.name,
      status: params.status,
      type: params.type,
    });

    return FinanceAccountMapper.toDomain(result);
  }
}
