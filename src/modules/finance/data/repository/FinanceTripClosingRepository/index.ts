import { Injectable, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType as DbOwnerType, Prisma } from '@db/client';
import {
  invoiceTotalsKeysOf,
  refreshCardInvoiceTotals,
} from '@finance/data/datasource/cardInvoiceTotals';
import {
  applyLedgerDeltas,
  lockCards,
  sumLedgerDeltas,
  toLedgerEntry,
} from '@finance/data/datasource/ledger';
import { toCalendarDate } from '@finance/data/datasource/mapper/CalendarDate';
import {
  ConfirmedAmount,
  ConfirmItemErrorCode,
  ConfirmRow,
  ConfirmWrite,
  EstimatedInvoiceNotice,
  EstimatedRow,
  UnpaidTripRow,
} from '@finance/domain/entity/TripClosing';
import { IFinanceTripClosingRepository } from '@finance/domain/repository';
import { ledgerDeltas } from '@finance/domain/service/LedgerBalance';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';

interface LockedRaw {
  account_id: null | string;
  amount_estimated: boolean;
  credit_card_id: null | string;
  id: string;
  invoice_month: null | string;
  paid: boolean | null;
  type: string;
  value: number;
}

// Spec 163: reads and the bulk write of the trip closing. The bulk write follows the 085/086/090 order: cards (id
// order), then the rows (id order), one UPDATE, the summed ledger deltas, one refresh of the invoice totals.
@Injectable()
export class FinanceTripClosingRepository implements IFinanceTripClosingRepository {
  constructor(private readonly db: Database) {}

  async confirmAmounts(items: ConfirmWrite[]): Promise<ConfirmedAmount[]> {
    const ids = [...new Set(items.map((item) => item.id))].sort();

    return this.db.client.$transaction(async (tx) => {
      const cardRows = await tx.financialTransaction.findMany({
        select: { credit_card_id: true },
        where: { credit_card_id: { not: null }, id: { in: ids } },
      });
      await lockCards(
        tx,
        cardRows.map((row) => row.credit_card_id as string),
      );
      const locked = await tx.$queryRaw<LockedRaw[]>(
        Prisma.sql`SELECT "id", "account_id", "amount_estimated", "credit_card_id", "invoice_month", "paid", "type"::text AS "type", "value" FROM "financial_transactions" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`,
      );
      const byId = new Map(locked.map((row) => [row.id, row]));
      const errors = await this.errorsUnderLock(tx, items, byId);

      if (errors.length > 0) {
        throw new UnprocessableEntityException({
          code: 'CONFIRM_ITEMS_INVALID',
          errors,
          message: 'Some expenses could not be confirmed',
          statusCode: 422,
        });
      }

      const results = items.map((item) => {
        const before = byId.get(item.id) as LockedRaw;

        return {
          id: item.id,
          iofAmount: item.accept ? null : item.iofAmount,
          value: item.accept ? before.value : item.value,
        };
      });
      const tuples = results.map(
        (item) => Prisma.sql`(${item.id}::text, ${item.value}::int, ${item.iofAmount}::int)`,
      );

      await tx.$executeRaw(
        Prisma.sql`UPDATE "financial_transactions" t SET "value" = v."value", "iof_amount" = v."iof", "amount_estimated" = false, "updated_at" = now() FROM (VALUES ${Prisma.join(tuples, ', ')}) AS v("id", "value", "iof") WHERE t."id" = v."id"`,
      );
      await applyLedgerDeltas(
        tx,
        sumLedgerDeltas(
          results.flatMap((item) => {
            const before = byId.get(item.id) as LockedRaw;

            return ledgerDeltas(
              toLedgerEntry(before),
              toLedgerEntry({ ...before, value: item.value }),
            );
          }),
        ),
      );
      await refreshCardInvoiceTotals(tx, invoiceTotalsKeysOf(locked));

      return results;
    });
  }

  async countEstimatedRows(tripId: string): Promise<number> {
    return this.db.client.financialTransaction.count({
      where: { amount_estimated: true, trip_id: tripId },
    });
  }

  async findConfirmRows(ids: string[]): Promise<ConfirmRow[]> {
    const rows = await this.db.client.financialTransaction.findMany({
      select: {
        amount_estimated: true,
        id: true,
        invoice_month: true,
        original_amount: true,
        original_currency: true,
        owner: true,
        owner_id: true,
      },
      where: { id: { in: ids } },
    });

    return rows.map((row) => ({
      amountEstimated: row.amount_estimated,
      id: row.id,
      invoiceMonth: row.invoice_month,
      originalAmount: row.original_amount,
      originalCurrency: row.original_currency,
      owner: OwnerType[row.owner],
      ownerId: row.owner_id,
    }));
  }

  async findEstimatedInvoiceNotices(userIds: string[]): Promise<EstimatedInvoiceNotice[]> {
    const groups = await this.db.client.financialTransaction.groupBy({
      _count: { _all: true },
      by: ['trip_id', 'credit_card_id', 'invoice_month', 'owner', 'owner_id'],
      where: {
        amount_estimated: true,
        credit_card_id: { not: null },
        invoice_month: { not: null },
        trip_id: { not: null },
      },
    });

    if (groups.length === 0) {
      return [];
    }

    const tripIds = [...new Set(groups.flatMap((group) => group.trip_id ?? []))];
    const cardIds = [...new Set(groups.flatMap((group) => group.credit_card_id ?? []))];
    const [trips, cards, travelers, payments] = await Promise.all([
      this.db.client.trip.findMany({
        select: { id: true, name: true, status: true },
        where: { id: { in: tripIds }, status: { not: 'IDEA' } },
      }),
      this.db.client.financialCreditCard.findMany({
        select: { closing_day: true, due_day: true, id: true, title: true },
        where: { id: { in: cardIds } },
      }),
      this.db.client.tripTraveler.findMany({
        select: { trip_id: true, user_id: true },
        where: {
          kind: 'MEMBER',
          notifications_muted: false,
          trip_id: { in: tripIds },
          user_id: { not: null },
        },
      }),
      this.db.client.financialInvoicePayment.findMany({
        select: { credit_card_id: true, invoice_month: true },
        where: { credit_card_id: { in: cardIds } },
      }),
    ]);
    const tripOf = new Map(trips.map((trip) => [trip.id, trip]));
    const cardOf = new Map(cards.map((card) => [card.id, card]));
    const paid = new Set(payments.map((item) => `${item.credit_card_id}|${item.invoice_month}`));
    const members = new Map<string, string[]>();

    for (const traveler of travelers) {
      members.set(traveler.trip_id, [
        ...(members.get(traveler.trip_id) ?? []),
        traveler.user_id as string,
      ]);
    }

    const merged = new Map<string, EstimatedInvoiceNotice>();

    for (const group of groups) {
      const trip = tripOf.get(group.trip_id as string);
      const card = cardOf.get(group.credit_card_id as string);

      if (!trip || !card || trip.status === 'CANCELLED') {
        continue;
      }
      if (paid.has(`${group.credit_card_id}|${group.invoice_month}`)) {
        continue;
      }

      const recipients = group.owner === 'USER' ? [group.owner_id] : (members.get(trip.id) ?? []);
      const key = `${trip.id}|${card.id}|${group.invoice_month}`;
      const found = merged.get(key);
      const wanted = recipients.filter((id) => userIds.includes(id));

      merged.set(key, {
        cardTitle: card.title,
        closingDay: card.closing_day,
        count: (found?.count ?? 0) + group._count._all,
        creditCardId: card.id,
        dueDay: card.due_day,
        invoiceMonth: group.invoice_month as string,
        recipientIds: [...new Set([...(found?.recipientIds ?? []), ...wanted])],
        tripId: trip.id,
        tripName: trip.name,
      });
    }

    return [...merged.values()].filter((notice) => notice.recipientIds.length > 0);
  }

  async findEstimatedRows(tripId: string): Promise<EstimatedRow[]> {
    const rows = await this.db.client.financialTransaction.findMany({
      orderBy: [{ date: 'asc' }, { created_at: 'asc' }, { id: 'asc' }],
      select: {
        account: { select: { name: true } },
        account_id: true,
        credit_card: {
          select: {
            closing_day: true,
            created_at: true,
            currency: true,
            due_day: true,
            id: true,
            limit: true,
            payment_day: true,
            title: true,
          },
        },
        credit_card_id: true,
        date: true,
        description: true,
        fx_rate: true,
        id: true,
        invoice_month: true,
        original_amount: true,
        original_currency: true,
        owner: true,
        owner_id: true,
        value: true,
      },
      where: { amount_estimated: true, trip_id: tripId },
    });
    const pairs = invoiceTotalsKeysOf(rows);
    const payments =
      pairs.length === 0
        ? []
        : await this.db.client.financialInvoicePayment.findMany({
            select: { credit_card_id: true, invoice_month: true },
            where: {
              OR: pairs.map((pair) => ({
                credit_card_id: pair.creditCardId,
                invoice_month: pair.invoiceMonth,
              })),
            },
          });
    const paid = new Set(payments.map((item) => `${item.credit_card_id}|${item.invoice_month}`));

    return rows.map((row) => ({
      accountId: row.account_id,
      accountName: row.account?.name ?? null,
      card: row.credit_card
        ? {
            closingDay: row.credit_card.closing_day,
            createdAt: row.credit_card.created_at,
            currency: row.credit_card.currency,
            dueDay: row.credit_card.due_day,
            id: row.credit_card.id,
            limit: row.credit_card.limit,
            paymentDay: row.credit_card.payment_day,
            title: row.credit_card.title,
          }
        : null,
      date: toCalendarDate(row.date),
      description: row.description,
      fxRate: row.fx_rate === null ? null : row.fx_rate.toFixed(6),
      id: row.id,
      invoiceMonth: row.invoice_month,
      invoicePaid: paid.has(`${row.credit_card_id}|${row.invoice_month}`),
      originalAmount: row.original_amount,
      originalCurrency: row.original_currency,
      owner: OwnerType[row.owner],
      ownerId: row.owner_id,
      userId: row.owner === 'USER' ? row.owner_id : null,
      value: row.value,
    }));
  }

  async findUnpaidRows(
    tripId: string,
    today: string,
  ): Promise<({ owner: string; ownerId: string } & UnpaidTripRow)[]> {
    const rows = await this.db.client.financialTransaction.findMany({
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
      select: { date: true, description: true, id: true, owner: true, owner_id: true, value: true },
      where: {
        account_id: { not: null },
        date: { lte: new Date(`${today}T00:00:00.000Z`) },
        paid: false,
        projected: false,
        trip_id: tripId,
        type: 'EXPENSE',
      },
    });

    return rows.map((row) => ({
      date: toCalendarDate(row.date),
      description: row.description,
      id: row.id,
      owner: row.owner,
      ownerId: row.owner_id,
      value: row.value,
    }));
  }

  async sumIof(tripId: string, owners: { owner: string; ownerId: string }[]): Promise<number> {
    if (owners.length === 0) {
      return 0;
    }

    const result = await this.db.client.financialTransaction.aggregate({
      _sum: { iof_amount: true },
      where: {
        OR: owners.map((item) => ({ owner: item.owner as DbOwnerType, owner_id: item.ownerId })),
        trip_id: tripId,
      },
    });

    return result._sum.iof_amount ?? 0;
  }

  // NOT_FOUND / NOT_ESTIMATED / INVOICE_PAID can only be trusted once the rows are locked.
  private async errorsUnderLock(
    tx: Prisma.TransactionClient,
    items: ConfirmWrite[],
    byId: Map<string, LockedRaw>,
  ): Promise<{ code: ConfirmItemErrorCode; id: string }[]> {
    const errors: { code: ConfirmItemErrorCode; id: string }[] = [];
    const changing = items.filter((item) => !item.accept && byId.has(item.id));
    const pairs = invoiceTotalsKeysOf(changing.map((item) => byId.get(item.id) as LockedRaw));
    const payments =
      pairs.length === 0
        ? []
        : await tx.financialInvoicePayment.findMany({
            select: { credit_card_id: true, invoice_month: true },
            where: {
              OR: pairs.map((pair) => ({
                credit_card_id: pair.creditCardId,
                invoice_month: pair.invoiceMonth,
              })),
            },
          });
    const paid = new Set(payments.map((item) => `${item.credit_card_id}|${item.invoice_month}`));

    for (const item of items) {
      const row = byId.get(item.id);

      if (!row) {
        errors.push({ code: 'NOT_FOUND', id: item.id });
      } else if (!row.amount_estimated) {
        errors.push({ code: 'NOT_ESTIMATED', id: item.id });
      } else if (!item.accept && paid.has(`${row.credit_card_id}|${row.invoice_month}`)) {
        errors.push({ code: 'INVOICE_PAID', id: item.id });
      }
    }

    return errors;
  }
}
