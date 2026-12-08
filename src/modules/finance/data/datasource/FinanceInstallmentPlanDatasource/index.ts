import { Injectable, NotFoundException } from '@nestjs/common';

import { Prisma } from '@db/client';
import {
  invoiceTotalsKeysOf,
  invoiceTotalsKeysWhere,
  refreshCardInvoiceTotals,
} from '@finance/data/datasource/cardInvoiceTotals';
import { TRANSACTION_RELATIONS } from '@finance/data/datasource/FinanceTransactionDatasource';
import {
  assertInvoicesNotPaid,
  assertNoPaidInstallment,
  lockCards,
} from '@finance/data/datasource/ledger';
import { toOwnerWhere } from '@finance/data/datasource/mapper/OwnerWhere';
import {
  applyTagNames,
  resolveTagIds,
  setTransactionTags,
  tagIdsOfRow,
} from '@finance/data/datasource/tags';
import {
  CreateInstallmentPlanDatasourceParams,
  FinancialInstallmentPlanWithCard,
  FinancialInstallmentPlanWithRows,
  IFinanceInstallmentPlanDatasource,
  InstallmentRowDatasourceParams,
  RecreateInstallmentPlanDatasourceParams,
  UpdateInstallmentPlanTextDatasourceParams,
  UpdateInstallmentsFromDatasourceParams,
} from '@finance/data/repository/datasource/IFinanceInstallmentPlanDatasource';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { addInvoiceMonths } from '@finance/domain/service/InvoiceCalculator';
import { Database } from '@shared/infra/db/Database';

// Every write locks the card row first (like invoice payments and purchases), so a payment can't land
// between "check no installment is paid" and the write (spec 030 NFR).
@Injectable()
export class FinanceInstallmentPlanDatasource implements IFinanceInstallmentPlanDatasource {
  constructor(private readonly db: Database) {}

  async create(params: CreateInstallmentPlanDatasourceParams): Promise<string> {
    return this.db.client.$transaction(async (tx) => {
      await lockCards(tx, [params.credit_card_id]);
      await assertInvoicesNotPaid(
        tx,
        params.credit_card_id,
        params.rows.map((row) => row.invoice_month),
      );
      const plan = await tx.financialInstallmentPlan.create({
        data: {
          category_id: params.category_id,
          credit_card_id: params.credit_card_id,
          currency: params.currency,
          date: params.date,
          description: params.description,
          installment_count: params.rows.length,
          notes: params.notes,
          owner: params.owner,
          owner_id: params.owner_id,
          total_value: sumOf(params.rows),
          trip_booking_id: params.trip_booking_id,
          trip_id: params.trip_id,
        },
        select: { id: true },
      });
      const rows = toRows(params.rows, { ...params, plan_id: plan.id });

      await tx.financialTransaction.createMany({ data: rows });
      await refreshCardInvoiceTotals(tx, invoiceTotalsKeysOf(rows));

      if (params.tag_names && params.tag_names.length > 0) {
        await applyTagNames(tx, {
          names: params.tag_names,
          owner: params.owner,
          ownerId: params.owner_id,
          where: { installment_plan_id: plan.id },
        });
      }

      return plan.id;
    });
  }

  async delete(id: string): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const cardId = await this.cardOf(tx, id);
      await lockCards(tx, [cardId]);
      await assertNoPaidInstallment(tx, cardId, await this.monthsOf(tx, id));

      // Spec 090: the plan's installments and its prepayment discount row (read before they go).
      const keysBefore = await invoiceTotalsKeysWhere(tx, {
        OR: [{ installment_plan_id: id }, { prepayment: { installment_plan_id: id } }],
      });

      // A prepayment and its discount row point at each other: break the cycle, then drop discount, rows, record (spec 032 FR 19).
      const prepayment = await tx.financialInstallmentPrepayment.findUnique({
        select: { id: true },
        where: { installment_plan_id: id },
      });

      if (prepayment) {
        await tx.financialInstallmentPrepayment.update({
          data: { discount_transaction_id: null },
          where: { id: prepayment.id },
        });
        await tx.financialTransaction.deleteMany({
          where: { installment_plan_id: null, prepayment_id: prepayment.id },
        });
      }

      await tx.financialTransaction.deleteMany({ where: { installment_plan_id: id } });
      await refreshCardInvoiceTotals(tx, keysBefore);

      if (prepayment) {
        await tx.financialInstallmentPrepayment.delete({ where: { id: prepayment.id } });
      }

      await tx.financialInstallmentPlan.delete({ where: { id } });
    });
  }

  async findById(id: string): Promise<FinancialInstallmentPlanWithRows | null> {
    return this.db.client.financialInstallmentPlan.findUnique({
      include: {
        prepayment: { include: { discount_transaction: { select: { value: true } } } },
        transactions: {
          include: TRANSACTION_RELATIONS,
          orderBy: { installment_number: 'asc' },
        },
      },
      where: { id },
    });
  }

  async findManyByCategoryIds(categoryIds: string[]): Promise<FinancialInstallmentPlanWithCard[]> {
    return this.db.client.financialInstallmentPlan.findMany({
      include: {
        credit_card: { select: { closing_day: true } },
        prepayment: { include: { discount_transaction: { select: { value: true } } } },
        transactions: {
          include: TRANSACTION_RELATIONS,
          orderBy: { installment_number: 'asc' },
        },
      },
      where: { category_id: { in: categoryIds } },
    });
  }

  async findManyByOwners(owners: OwnerAccess[]): Promise<FinancialInstallmentPlanWithCard[]> {
    return this.db.client.financialInstallmentPlan.findMany({
      include: {
        credit_card: { select: { closing_day: true } },
        prepayment: { include: { discount_transaction: { select: { value: true } } } },
        transactions: {
          include: TRANSACTION_RELATIONS,
          orderBy: { installment_number: 'asc' },
        },
      },
      where: toOwnerWhere(owners),
    });
  }

  async recreate(params: RecreateInstallmentPlanDatasourceParams): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const oldCardId = await this.cardOf(tx, params.id);
      await lockCards(tx, [oldCardId, params.credit_card_id]);
      await assertNoPaidInstallment(tx, oldCardId, await this.monthsOf(tx, params.id));
      await assertInvoicesNotPaid(
        tx,
        params.credit_card_id,
        params.rows.map((row) => row.invoice_month),
      );
      const plan = await tx.financialInstallmentPlan.update({
        data: {
          category_id: params.category_id,
          credit_card_id: params.credit_card_id,
          date: params.date,
          description: params.description,
          installment_count: params.rows.length,
          notes: params.notes,
          total_value: sumOf(params.rows),
        },
        where: { id: params.id },
      });
      // Spec 043: the recreated rows keep the tags of the first installment unless names are given.
      const kept = await tagIdsOfRow(tx, { installment_plan_id: params.id });

      const keysBefore = await invoiceTotalsKeysWhere(tx, { installment_plan_id: params.id });
      const newRows = toRows(params.rows, {
        category_id: params.category_id,
        credit_card_id: params.credit_card_id,
        currency: plan.currency,
        date: params.date,
        description: params.description,
        notes: params.notes,
        owner: plan.owner,
        owner_id: plan.owner_id,
        plan_id: params.id,
      });

      await tx.financialTransaction.deleteMany({ where: { installment_plan_id: params.id } });
      await tx.financialTransaction.createMany({ data: newRows });
      await refreshCardInvoiceTotals(tx, [...keysBefore, ...invoiceTotalsKeysOf(newRows)]);

      const created = await tx.financialTransaction.findMany({
        select: { id: true },
        where: { installment_plan_id: params.id },
      });
      const tagIds =
        params.tag_names === undefined
          ? kept
          : await resolveTagIds(tx, {
              names: params.tag_names,
              owner: plan.owner,
              ownerId: plan.owner_id,
            });

      if (tagIds.length > 0) {
        await setTransactionTags(
          tx,
          created.map((row) => row.id),
          tagIds,
        );
      }
    });
  }
  // Paid installments can still be renamed and recategorized (spec 030 FR 16): no paid check.
  private async cardOf(tx: Prisma.TransactionClient, planId: string): Promise<string> {
    const plan = await tx.financialInstallmentPlan.findUnique({
      select: { credit_card_id: true },
      where: { id: planId },
    });
    if (!plan) {
      throw new NotFoundException();
    }
    return plan.credit_card_id;
  }

  async updateFromNumber(params: UpdateInstallmentsFromDatasourceParams): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      const cardId = await this.cardOf(tx, params.plan_id);
      const where = {
        installment_number: { gte: params.from_number },
        installment_plan_id: params.plan_id,
      };
      await lockCards(tx, [cardId]);
      const shift = params.invoice_month_shift ?? 0;
      let keysBefore: Awaited<ReturnType<typeof invoiceTotalsKeysWhere>> = [];
      if (params.value !== undefined || shift !== 0) {
        const rows = await tx.financialTransaction.findMany({
          select: { invoice_month: true },
          where,
        });
        const months = rows.map((row) => row.invoice_month as string);
        // A paid installment neither changes value nor leaves its invoice (spec 030 FR 14, spec 095 FR 7).
        await assertNoPaidInstallment(tx, cardId, months);
        if (shift !== 0) {
          // The moved rows may not land on a paid invoice either; one failure moves nothing.
          await assertInvoicesNotPaid(
            tx,
            cardId,
            months.map((month) => addInvoiceMonths(month, shift)),
          );
          keysBefore = await invoiceTotalsKeysWhere(tx, where);
          await tx.$executeRaw(
            Prisma.sql`UPDATE "financial_transactions" SET "invoice_month" = to_char(to_date("invoice_month" || '-01', 'YYYY-MM-DD') + make_interval(months => ${shift}), 'YYYY-MM') WHERE "installment_plan_id" = ${params.plan_id} AND "installment_number" >= ${params.from_number}`,
          );
        }
      }
      await tx.financialTransaction.updateMany({
        data: {
          category_id: params.category_id,
          description: params.description,
          notes: params.notes,
          value: params.value,
        },
        where,
      });
      if (params.value !== undefined || shift !== 0) {
        // Spec 090: a value change or a move of invoice moves the totals (text and category never do).
        await refreshCardInvoiceTotals(tx, [
          ...keysBefore,
          ...(await invoiceTotalsKeysWhere(tx, where)),
        ]);
      }

      if (params.tag_names !== undefined) {
        const plan = await tx.financialInstallmentPlan.findUniqueOrThrow({
          select: { owner: true, owner_id: true },
          where: { id: params.plan_id },
        });

        await applyTagNames(tx, {
          names: params.tag_names,
          owner: plan.owner,
          ownerId: plan.owner_id,
          where,
        });
      }
    });
  }

  async updateText(params: UpdateInstallmentPlanTextDatasourceParams): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      await lockCards(tx, [await this.cardOf(tx, params.id)]);
      const data = {
        category_id: params.category_id,
        description: params.description,
        notes: params.notes,
      };
      await tx.financialInstallmentPlan.update({ data, where: { id: params.id } });
      await tx.financialTransaction.updateMany({
        data,
        where: { installment_plan_id: params.id },
      });

      if (params.tag_names !== undefined) {
        const plan = await tx.financialInstallmentPlan.findUniqueOrThrow({
          select: { owner: true, owner_id: true },
          where: { id: params.id },
        });

        await applyTagNames(tx, {
          names: params.tag_names,
          owner: plan.owner,
          ownerId: plan.owner_id,
          where: { installment_plan_id: params.id },
        });
      }
    });
  }
  // Read after the card lock, so a payment that committed before it is seen.
  private async monthsOf(tx: Prisma.TransactionClient, planId: string): Promise<string[]> {
    const rows = await tx.financialTransaction.findMany({
      select: { invoice_month: true },
      where: { installment_plan_id: planId },
    });
    return rows.map((row) => row.invoice_month as string);
  }
}
interface RowsContext {
  category_id: string;
  credit_card_id: string;
  currency: string;
  date: Date;
  description: string;
  notes?: null | string;
  owner: Prisma.FinancialTransactionCreateManyInput['owner'];
  owner_id: string;
  plan_id: string;
}

function sumOf(rows: InstallmentRowDatasourceParams[]): number {
  return rows.reduce((total, row) => total + row.value, 0);
}
function toRows(
  rows: InstallmentRowDatasourceParams[],
  context: RowsContext,
): Prisma.FinancialTransactionCreateManyInput[] {
  return rows.map((row, index) => ({
    category_id: context.category_id,
    credit_card_id: context.credit_card_id,
    currency: context.currency,
    date: context.date,
    description: context.description,
    installment_number: index + 1,
    installment_plan_id: context.plan_id,
    invoice_month: row.invoice_month,
    notes: context.notes,
    owner: context.owner,
    owner_id: context.owner_id,
    type: 'EXPENSE',
    value: row.value,
  }));
}
