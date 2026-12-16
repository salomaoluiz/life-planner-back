import { Injectable, NotFoundException } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import {
  applyLedgerDeltas,
  lockAccounts,
  sumLedgerDeltas,
  toLedgerEntry,
} from '@finance/data/datasource/ledger';
import {
  CreateTransferSeriesDatasourceParams,
  DeleteTransferSeriesFromDatasourceParams,
  FinancialTransferRecord,
  IFinanceTransferDatasource,
  MaterializeTransferSeriesDatasourceParams,
  UpdateTransferSeriesTemplateDatasourceParams,
  WriteTransferDatasourceParams,
} from '@finance/data/repository/datasource/IFinanceTransferDatasource';
import { SYSTEM_CATEGORY_IDS } from '@finance/domain/entity/SystemCategory';
import { SystemCategoryKey } from '@finance/domain/enum';
import { LedgerDelta, ledgerDeltas } from '@finance/domain/service/LedgerBalance';
import { Database } from '@shared/infra/db/Database';

const TRANSFER_INCLUDE = { transactions: { select: { category_id: true, id: true } } } as const;
const ROW_SELECT = {
  account_id: true,
  category_id: true,
  id: true,
  paid: true,
  type: true,
  value: true,
} as const;

interface PlannedRow {
  categoryId: string;
  data: Prisma.FinancialTransactionUncheckedCreateInput;
}

// Spec 098 FR 2: the out row (origin), the in row (destination, only once the amount in is known) and the fee row
// (destination, dated with the in side) are ordinary transactions that follow the transfer's `paid`.
function accountIdsOf(transfer: {
  from_account_id: null | string;
  to_account_id: null | string;
}): string[] {
  return [transfer.from_account_id, transfer.to_account_id].filter(
    (id): id is string => id !== null,
  );
}
async function lockTransferRow(tx: Prisma.TransactionClient, id: string) {
  return tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM "financial_transfers" WHERE "id" = ${id} FOR UPDATE`,
  );
}
function planRows(params: WriteTransferDatasourceParams): PlannedRow[] {
  const common = {
    description: params.description,
    notes: params.notes,
    paid: params.paid,
  };
  const rows: PlannedRow[] = [
    {
      categoryId: SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_OUT],
      data: {
        ...common,
        account_id: params.from.account_id,
        category_id: SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_OUT],
        currency: params.from.currency,
        date: params.date_out,
        owner: params.from.owner as OwnerType,
        owner_id: params.from.owner_id,
        type: 'EXPENSE',
        value: params.amount_out,
      },
    },
  ];

  if (params.amount_in !== null) {
    rows.push({
      categoryId: SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_IN],
      data: {
        ...common,
        account_id: params.to.account_id,
        category_id: SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_IN],
        currency: params.to.currency,
        date: params.date_in,
        owner: params.to.owner as OwnerType,
        owner_id: params.to.owner_id,
        type: 'INCOME',
        value: params.amount_in,
      },
    });
  }

  if (params.fee !== null) {
    rows.push({
      categoryId: SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_FEE],
      data: {
        ...common,
        account_id: params.to.account_id,
        category_id: SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_FEE],
        currency: params.to.currency,
        date: params.date_in,
        owner: params.to.owner as OwnerType,
        owner_id: params.to.owner_id,
        type: 'EXPENSE',
        value: params.fee,
      },
    });
  }

  return rows;
}
function transferData(params: WriteTransferDatasourceParams) {
  return {
    amount_in: params.amount_in,
    amount_out: params.amount_out,
    currency_in: params.to.currency,
    currency_out: params.from.currency,
    date_in: params.date_in,
    date_out: params.date_out,
    description: params.description,
    fee: params.fee,
    from_account_id: params.from.account_id,
    notes: params.notes,
    paid: params.paid,
    to_account_id: params.to.account_id,
  };
}

// Writes one transfer with its rows; the ledger deltas are returned so a caller can apply many at once.
async function insertTransfer(
  tx: Prisma.TransactionClient,
  params: WriteTransferDatasourceParams,
): Promise<{ deltas: LedgerDelta[]; id: string }> {
  const transfer = await tx.financialTransfer.create({
    data: {
      ...transferData(params),
      created_by: params.created_by,
      occurrence_number: params.occurrence_number,
      recurrence_id: params.recurrence_id,
      trip_id: params.trip_id,
    },
    select: { id: true },
  });
  const deltas: LedgerDelta[] = [];

  for (const row of planRows(params)) {
    const created = await tx.financialTransaction.create({
      data: { ...row.data, transfer_id: transfer.id },
      select: ROW_SELECT,
    });
    deltas.push(...ledgerDeltas(undefined, toLedgerEntry(created)));
  }

  return { deltas, id: transfer.id };
}

@Injectable()
export class FinanceTransferDatasource implements IFinanceTransferDatasource {
  constructor(private readonly db: Database) {}

  // The transfer, its rows and both ledgers change in ONE database transaction, accounts locked in id order.
  async create(params: WriteTransferDatasourceParams): Promise<FinancialTransferRecord> {
    return this.db.client.$transaction(async (tx) => {
      await lockAccounts(tx, [params.from.account_id, params.to.account_id]);
      const { deltas, id } = await insertTransfer(tx, params);

      await applyLedgerDeltas(tx, sumLedgerDeltas(deltas));

      return tx.financialTransfer.findUniqueOrThrow({ include: TRANSFER_INCLUDE, where: { id } });
    }) as Promise<FinancialTransferRecord>;
  }

  // All transfers or none: every account is locked once, in id order, and each ledger moves by its net total.
  async createMany(params: WriteTransferDatasourceParams[]): Promise<number> {
    if (params.length === 0) {
      return 0;
    }

    return this.db.client.$transaction(async (tx) => {
      await lockAccounts(
        tx,
        params.flatMap((item) => [item.from.account_id, item.to.account_id]),
      );
      const deltas: LedgerDelta[] = [];

      for (const item of params) {
        deltas.push(...(await insertTransfer(tx, item)).deltas);
      }
      await applyLedgerDeltas(tx, sumLedgerDeltas(deltas));

      return params.length;
    });
  }

  // The series row and its first occurrences (the first one is what the user typed) commit together.
  async createSeries(
    params: CreateTransferSeriesDatasourceParams,
  ): Promise<FinancialTransferRecord> {
    const [first] = params.occurrences;

    return this.db.client.$transaction(async (tx) => {
      await lockAccounts(tx, [first.from.account_id, first.to.account_id]);
      const series = await tx.financialRecurrence.create({
        data: {
          account_id: first.from.account_id,
          // Only a same-currency series has a fixed amount in.
          amount_in: first.from.currency === first.to.currency ? first.amount_out : null,
          category_id: SYSTEM_CATEGORY_IDS[SystemCategoryKey.TRANSFER_OUT],
          currency: first.from.currency,
          description: first.description,
          end_date: params.end_date,
          frequency_interval: params.frequency_interval,
          frequency_unit: params.frequency_unit,
          last_generated_number: params.last_generated_number,
          next_occurrence_date: params.next_occurrence_date,
          notes: first.notes,
          owner: first.from.owner,
          owner_id: first.from.owner_id,
          start_date: first.date_out,
          status: params.status,
          to_account_id: first.to.account_id,
          trip_id: first.trip_id,
          type: 'EXPENSE',
          value: first.amount_out,
        },
        select: { id: true },
      });
      const deltas: LedgerDelta[] = [];
      let firstId = '';

      for (const occurrence of params.occurrences) {
        const inserted = await insertTransfer(tx, { ...occurrence, recurrence_id: series.id });

        firstId = firstId || inserted.id;
        deltas.push(...inserted.deltas);
      }
      await applyLedgerDeltas(tx, sumLedgerDeltas(deltas));

      return tx.financialTransfer.findUniqueOrThrow({
        include: TRANSFER_INCLUDE,
        where: { id: firstId },
      });
    }) as Promise<FinancialTransferRecord>;
  }

  async delete(id: string): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      await lockTransferRow(tx, id);
      const existing = await tx.financialTransfer.findUnique({
        select: {
          from_account_id: true,
          to_account_id: true,
          transactions: { select: ROW_SELECT },
        },
        where: { id },
      });

      if (!existing) {
        throw new NotFoundException('Transfer not found');
      }
      await lockAccounts(tx, [
        ...accountIdsOf(existing),
        ...existing.transactions
          .map((row) => row.account_id)
          .filter((value): value is string => value !== null),
      ]);
      const deltas = existing.transactions.flatMap((row) =>
        ledgerDeltas(toLedgerEntry(row), undefined),
      );

      await tx.financialTransaction.deleteMany({ where: { transfer_id: id } });
      await applyLedgerDeltas(tx, sumLedgerDeltas(deltas));
      await tx.financialTransfer.delete({ where: { id } });
    });
  }

  // Spec 162 FR 6: the transfers linked to a trip that leave or enter one of the accounts, newest first, ONE read.
  async findByIds(ids: string[]): Promise<FinancialTransferRecord[]> {
    return this.db.client.financialTransfer.findMany({
      include: TRANSFER_INCLUDE,
      where: { id: { in: ids } },
    }) as Promise<FinancialTransferRecord[]>;
  }

  async findByTripAndAccounts(
    tripId: string,
    accountIds: string[],
  ): Promise<FinancialTransferRecord[]> {
    return this.db.client.financialTransfer.findMany({
      include: TRANSFER_INCLUDE,
      orderBy: [{ date_out: 'desc' }, { id: 'desc' }],
      where: {
        OR: [{ from_account_id: { in: accountIds } }, { to_account_id: { in: accountIds } }],
        trip_id: tripId,
      },
    }) as Promise<FinancialTransferRecord[]>;
  }

  async findSeriesFrom(
    recurrenceId: string,
    fromNumber: number,
  ): Promise<FinancialTransferRecord[]> {
    return this.db.client.financialTransfer.findMany({
      include: TRANSFER_INCLUDE,
      orderBy: { occurrence_number: 'asc' },
      where: { occurrence_number: { gte: fromNumber }, recurrence_id: recurrenceId },
    }) as Promise<FinancialTransferRecord[]>;
  }

  async updateSeriesTemplate(
    recurrenceId: string,
    patch: UpdateTransferSeriesTemplateDatasourceParams,
  ): Promise<void> {
    await this.db.client.financialRecurrence.update({ data: patch, where: { id: recurrenceId } });
  }

  // The occurrences from a number on go away with their rows (ledgers reverted); the series then ends at the previous
  // one, or is removed when nothing is left of it.
  async deleteSeriesFrom(params: DeleteTransferSeriesFromDatasourceParams): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM "financial_recurrences" WHERE "id" = ${params.recurrence_id} FOR UPDATE`,
      );
      const transfers = await tx.financialTransfer.findMany({
        select: {
          from_account_id: true,
          id: true,
          to_account_id: true,
          transactions: { select: ROW_SELECT },
        },
        where: {
          occurrence_number: { gte: params.from_number },
          recurrence_id: params.recurrence_id,
        },
      });
      const rows = transfers.flatMap((transfer) => transfer.transactions);

      await lockAccounts(
        tx,
        transfers.flatMap((transfer) => accountIdsOf(transfer)),
      );
      const ids = transfers.map((transfer) => transfer.id);

      await tx.financialTransaction.deleteMany({ where: { transfer_id: { in: ids } } });
      await applyLedgerDeltas(
        tx,
        sumLedgerDeltas(rows.flatMap((row) => ledgerDeltas(toLedgerEntry(row), undefined))),
      );
      await tx.financialTransfer.deleteMany({ where: { id: { in: ids } } });

      if (params.delete_series) {
        await tx.financialRecurrence.delete({ where: { id: params.recurrence_id } });
      } else {
        await tx.financialRecurrence.update({
          data: {
            end_date: params.end_date,
            last_generated_number: params.last_generated_number,
            next_occurrence_date: null,
            status: 'ENDED',
          },
          where: { id: params.recurrence_id },
        });
      }
    });
  }

  async findById(id: string): Promise<FinancialTransferRecord | null> {
    return this.db.client.financialTransfer.findUnique({
      include: TRANSFER_INCLUDE,
      where: { id },
    }) as Promise<FinancialTransferRecord | null>;
  }

  // Spec 098 FR 8: the missing occurrences of one series, each an unpaid transfer. The series row is locked and checked
  // against `expected_last`, so concurrent reads create each occurrence once; numbers that already exist are skipped.
  async materializeSeries(params: MaterializeTransferSeriesDatasourceParams): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        {
          account_id: string;
          amount_in: null | number;
          description: string;
          last_generated_number: number;
          notes: null | string;
          to_account_id: string;
          value: number;
        }[]
      >(
        Prisma.sql`SELECT "account_id", "amount_in", "description", "last_generated_number", "notes", "to_account_id", "value" FROM "financial_recurrences" WHERE "id" = ${params.id} AND "to_account_id" IS NOT NULL FOR UPDATE`,
      );

      if (locked.length === 0 || locked[0].last_generated_number !== params.expected_last) {
        return;
      }
      const series = locked[0];

      if (params.occurrences.length > 0) {
        await lockAccounts(tx, [series.account_id, series.to_account_id]);
        const accounts = await tx.financialAccount.findMany({
          select: { currency: true, id: true, owner: true, owner_id: true },
          where: { id: { in: [series.account_id, series.to_account_id] } },
        });
        function side(id: string) {
          const account = accounts.find((item) => item.id === id) as (typeof accounts)[number];

          return {
            account_id: account.id,
            currency: account.currency,
            owner: account.owner,
            owner_id: account.owner_id,
          };
        }
        const first = await tx.financialTransfer.findFirst({
          orderBy: { occurrence_number: 'asc' },
          select: { created_by: true },
          where: { recurrence_id: params.id },
        });
        const existing = await tx.financialTransfer.findMany({
          select: { occurrence_number: true },
          where: {
            occurrence_number: { in: params.occurrences.map((item) => item.number) },
            recurrence_id: params.id,
          },
        });
        const deltas: LedgerDelta[] = [];

        for (const occurrence of params.occurrences) {
          if (existing.some((row) => row.occurrence_number === occurrence.number)) {
            continue;
          }
          const inserted = await insertTransfer(tx, {
            amount_in: series.amount_in,
            amount_out: series.value,
            created_by: first?.created_by ?? '',
            date_in: occurrence.date,
            date_out: occurrence.date,
            description: series.description,
            fee: null,
            from: side(series.account_id),
            notes: series.notes,
            occurrence_number: occurrence.number,
            paid: false,
            recurrence_id: params.id,
            to: side(series.to_account_id),
          });

          deltas.push(...inserted.deltas);
        }
        await applyLedgerDeltas(tx, sumLedgerDeltas(deltas));
      }

      await tx.financialRecurrence.update({
        data: {
          last_generated_number: params.last_generated_number,
          next_occurrence_date: params.next_occurrence_date,
          status: params.status,
        },
        where: { id: params.id },
      });
    });
  }

  // Rows are rewritten in place (same ids); a row whose side disappeared (the fee) is deleted and a new one (the in row
  // once the amount in is known) is created. The net change of each ledger is applied once, in account id order.
  async update(
    id: string,
    params: WriteTransferDatasourceParams,
  ): Promise<FinancialTransferRecord> {
    return this.db.client.$transaction(async (tx) => {
      await lockTransferRow(tx, id);
      const existing = await tx.financialTransfer.findUnique({
        select: {
          from_account_id: true,
          to_account_id: true,
          transactions: { select: ROW_SELECT },
        },
        where: { id },
      });

      if (!existing) {
        throw new NotFoundException('Transfer not found');
      }
      await lockAccounts(tx, [
        ...accountIdsOf(existing),
        params.from.account_id,
        params.to.account_id,
      ]);
      const planned = planRows(params);
      const deltas: LedgerDelta[] = [];

      for (const row of existing.transactions) {
        if (!planned.some((item) => item.categoryId === row.category_id)) {
          await tx.financialTransaction.delete({ where: { id: row.id } });
          deltas.push(...ledgerDeltas(toLedgerEntry(row), undefined));
        }
      }
      for (const item of planned) {
        const stored = existing.transactions.find((row) => row.category_id === item.categoryId);

        if (stored) {
          const updated = await tx.financialTransaction.update({
            data: item.data,
            select: ROW_SELECT,
            where: { id: stored.id },
          });
          deltas.push(...ledgerDeltas(toLedgerEntry(stored), toLedgerEntry(updated)));
        } else {
          const created = await tx.financialTransaction.create({
            data: { ...item.data, transfer_id: id },
            select: ROW_SELECT,
          });
          deltas.push(...ledgerDeltas(undefined, toLedgerEntry(created)));
        }
      }
      await applyLedgerDeltas(tx, sumLedgerDeltas(deltas));
      await tx.financialTransfer.update({ data: transferData(params), where: { id } });

      return tx.financialTransfer.findUniqueOrThrow({ include: TRANSFER_INCLUDE, where: { id } });
    }) as Promise<FinancialTransferRecord>;
  }
}
