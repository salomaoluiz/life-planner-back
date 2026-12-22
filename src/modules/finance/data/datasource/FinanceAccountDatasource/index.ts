import { Injectable } from '@nestjs/common';

import { FinancialAccount, Prisma } from '@db/client';
import { toOwnerWhere } from '@finance/data/datasource/mapper/OwnerWhere';
import {
  CreateAccountDatasourceParams,
  DatedSumRow,
  ExistsAccountDatasourceParams,
  FindPaidInflowsDatasourceParams,
  FindPaidSumsDatasourceParams,
  FindUnpaidSumsDatasourceParams,
  FindUnpaidSumsUntilDatasourceParams,
  IFinanceAccountDatasource,
  InflowSumRow,
  TransferInflowRow,
  UnpaidSumsRow,
  UpdateAccountDatasourceParams,
} from '@finance/data/repository/datasource/IFinanceAccountDatasource';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { Database } from '@shared/infra/db/Database';

@Injectable()
export class FinanceAccountDatasource implements IFinanceAccountDatasource {
  constructor(private readonly db: Database) {}

  async create(params: CreateAccountDatasourceParams): Promise<FinancialAccount> {
    return this.db.client.financialAccount.create({ data: params });
  }

  async delete(id: string): Promise<void> {
    await this.db.client.financialAccount.deleteMany({ where: { id } });
  }

  async exists(params: ExistsAccountDatasourceParams): Promise<boolean> {
    const found = await this.db.client.financialAccount.findFirst({
      select: { id: true },
      where: { owner: params.owner, owner_id: params.owner_id },
    });

    return found !== null;
  }

  async findById(id: string): Promise<FinancialAccount | null> {
    return this.db.client.financialAccount.findUnique({ where: { id } });
  }

  async findByIds(ids: string[]): Promise<FinancialAccount[]> {
    if (ids.length === 0) {
      return [];
    }

    return this.db.client.financialAccount.findMany({ where: { id: { in: ids } } });
  }

  async findByOwners(owners: OwnerAccess[]): Promise<FinancialAccount[]> {
    return this.db.client.financialAccount.findMany({ where: toOwnerWhere(owners) });
  }

  // Spec 161 FR 12: what came INTO each account between two days: paid INCOME rows (income and transfer in), balance
  // adjustments excluded; ONE grouped query served by the (account_id, date) index.
  async findPaidInflows(params: FindPaidInflowsDatasourceParams): Promise<InflowSumRow[]> {
    if (params.account_ids.length === 0) {
      return [];
    }

    const rows = await this.db.client.$queryRaw<{ account_id: string; amount: bigint }[]>(
      Prisma.sql`
        SELECT t."account_id", COALESCE(SUM(t."value"), 0) AS "amount"
        FROM "financial_transactions" t
        JOIN "financial_categories" c ON c."id" = t."category_id"
        WHERE t."account_id" IN (${Prisma.join(params.account_ids)}) AND t."paid" = true
          AND t."type" = 'INCOME' AND c."system_key" IS DISTINCT FROM 'BALANCE_ADJUSTMENT'
          AND t."date" >= ${params.from}::date AND t."date" <= ${params.to}::date
        GROUP BY t."account_id"`,
    );

    return rows.map((row) => ({ account_id: row.account_id, amount: Number(row.amount) }));
  }

  // Spec 168 FR 7: the paid transfer-in rows (098) of the accounts between two days, grouped by destination and origin
  // account, ONE query served by the (account_id, date) index. Balance adjustments are never transfer rows.
  async findPaidTransferInflows(
    params: FindPaidInflowsDatasourceParams,
  ): Promise<TransferInflowRow[]> {
    if (params.account_ids.length === 0) {
      return [];
    }

    const rows = await this.db.client.$queryRaw<
      { account_id: string; amount: bigint; from_account_id: null | string }[]
    >(
      Prisma.sql`
        SELECT t."account_id", tr."from_account_id", COALESCE(SUM(t."value"), 0) AS "amount"
        FROM "financial_transactions" t
        JOIN "financial_transfers" tr ON tr."id" = t."transfer_id"
        WHERE t."account_id" IN (${Prisma.join(params.account_ids)}) AND t."paid" = true
          AND t."type" = 'INCOME' AND tr."to_account_id" = t."account_id"
          AND t."date" >= ${params.from}::date AND t."date" <= ${params.to}::date
        GROUP BY t."account_id", tr."from_account_id"`,
    );

    return rows.map((row) => ({
      account_id: row.account_id,
      amount: Number(row.amount),
      from_account_id: row.from_account_id,
    }));
  }

  // Signed sums per account and day of the PAID rows dated from `from` on (spec 035 FR 15), ONE grouped query
  // served by the (account_id, date) index.
  async findPaidSumsFrom(params: FindPaidSumsDatasourceParams): Promise<DatedSumRow[]> {
    if (params.account_ids.length === 0) {
      return [];
    }

    const rows = await this.db.client.$queryRaw<
      { account_id: string; amount: bigint; date: string }[]
    >(
      Prisma.sql`
        SELECT "account_id", to_char("date", 'YYYY-MM-DD') AS "date",
          COALESCE(SUM(CASE WHEN "type" = 'INCOME' THEN "value" ELSE -"value" END), 0) AS "amount"
        FROM "financial_transactions"
        WHERE "account_id" IN (${Prisma.join(params.account_ids)}) AND "paid" = true
          AND "date" >= ${params.from}::date
        GROUP BY "account_id", "date"`,
    );

    return rows.map((row) => ({ ...row, amount: Number(row.amount) }));
  }

  // Signed sums (income +, expense −) of the UNPAID rows dated up to the end of the month, for all the
  // accounts in ONE grouped query served by the partial index on (account_id, date) WHERE paid = false.
  async findUnpaidSums(params: FindUnpaidSumsDatasourceParams): Promise<UnpaidSumsRow[]> {
    if (params.account_ids.length === 0) {
      return [];
    }

    const rows = await this.db.client.$queryRaw<
      { account_id: string; due_by_end_of_month: bigint }[]
    >(
      Prisma.sql`
        SELECT "account_id",
          COALESCE(SUM(CASE WHEN "type" = 'INCOME' THEN "value" ELSE -"value" END), 0) AS "due_by_end_of_month"
        FROM "financial_transactions"
        WHERE "account_id" IN (${Prisma.join(params.account_ids)}) AND "paid" = false
          AND "date" <= ${params.end_of_month}::date
        GROUP BY "account_id"`,
    );

    return rows.map((row) => ({
      account_id: row.account_id,
      due_by_end_of_month: Number(row.due_by_end_of_month),
    }));
  }

  // Signed sums per account and day of the UNPAID rows dated up to `to` (served by the partial index).
  async findUnpaidSumsUntil(params: FindUnpaidSumsUntilDatasourceParams): Promise<DatedSumRow[]> {
    if (params.account_ids.length === 0) {
      return [];
    }

    const rows = await this.db.client.$queryRaw<
      { account_id: string; amount: bigint; date: string }[]
    >(
      Prisma.sql`
        SELECT "account_id", to_char("date", 'YYYY-MM-DD') AS "date",
          COALESCE(SUM(CASE WHEN "type" = 'INCOME' THEN "value" ELSE -"value" END), 0) AS "amount"
        FROM "financial_transactions"
        WHERE "account_id" IN (${Prisma.join(params.account_ids)}) AND "paid" = false
          AND "date" <= ${params.to}::date
        GROUP BY "account_id", "date"`,
    );

    return rows.map((row) => ({ ...row, amount: Number(row.amount) }));
  }

  async update(params: UpdateAccountDatasourceParams): Promise<FinancialAccount> {
    const data = {
      archived_at: params.archived_at,
      icon: params.icon,
      name: params.name,
      status: params.status,
      type: params.type,
    };

    if (!params.clear_favorites) {
      return this.db.client.financialAccount.update({ data, where: { id: params.id } });
    }

    // Archiving: the account write and the removal of every user's favorite land together (spec 094 FR 4).
    const [, updated] = await this.db.client.$transaction([
      this.db.client.financialAccountFavorite.deleteMany({ where: { account_id: params.id } }),
      this.db.client.financialAccount.update({ data, where: { id: params.id } }),
    ]);

    return updated;
  }
}
