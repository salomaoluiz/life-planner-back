import { Injectable } from '@nestjs/common';

import { OwnerType, Prisma } from '@db/client';
import {
  IFinanceTripDatasource,
  TripCandidateRecord,
  TripGroupRecord,
  TripLinkRefs,
  TripRowRecord,
} from '@finance/data/repository/datasource/IFinanceTripDatasource';
import { FindTripCandidatesParams } from '@finance/domain/repository';
import { Database } from '@shared/infra/db/Database';

const ACCENTS = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const PLAIN = 'aaaaaeeeeiiiiooooouuuucn';
// Not a system row finance flows own: a transfer side or a split adjustment travels with its group.
const GROUP_SYSTEM_KEYS = ['TRANSFER_OUT', 'TRANSFER_IN', 'TRANSFER_FEE', 'SPLIT_ADJUSTMENT'];

const ROW_SELECT = {
  account: { select: { name: true } },
  account_id: true,
  amount_estimated: true,
  category: { select: { icon: true, icon_color: true, name: true, system_key: true } },
  category_id: true,
  created_at: true,
  credit_card: { select: { title: true } },
  credit_card_id: true,
  currency: true,
  date: true,
  description: true,
  fx_rate: true,
  fx_rate_source: true,
  id: true,
  installment_number: true,
  installment_plan: { select: { installment_count: true } },
  installment_plan_id: true,
  occurrence_number: true,
  original_amount: true,
  original_currency: true,
  owner: true,
  owner_id: true,
  paid: true,
  projected: true,
  recurrence_id: true,
  split: { select: { description: true } },
  split_id: true,
  transfer: { select: { description: true } },
  transfer_id: true,
  trip_booking_id: true,
  type: true,
  value: true,
} satisfies Prisma.FinancialTransactionSelect;

interface HeaderRow {
  id: string;
  owner: OwnerType;
  owner_id: string;
  trip_booking_id: null | string;
  trip_id: null | string;
}

class TripConflict extends Error {}

function foldedLike(column: Prisma.Sql, pattern: string): Prisma.Sql {
  return Prisma.sql`translate(lower(${column}), ${ACCENTS}, ${PLAIN}) ILIKE translate(lower(${pattern}), ${ACCENTS}, ${PLAIN})`;
}
function idsOf(refs: TripLinkRefs[], type: string): string[] {
  return refs.filter((ref) => ref.group_type === type).map((ref) => ref.group_id);
}

@Injectable()
export class FinanceTripDatasource implements IFinanceTripDatasource {
  constructor(private readonly db: Database) {}

  async countRows(tripId: string): Promise<number> {
    return this.db.client.financialTransaction.count({ where: { trip_id: tripId } });
  }

  // Spec 146 FR 13: the categories most used by the rows of the owner's other trips (not cancelled), one grouped read.
  async findPopularCategoryIds(params: {
    excludeTripId: string;
    limit: number;
    owner: OwnerType;
    ownerId: string;
  }): Promise<string[]> {
    const groups = await this.db.client.financialTransaction.groupBy({
      _count: { _all: true },
      by: ['category_id'],
      orderBy: [{ _count: { category_id: 'desc' } }, { category_id: 'asc' }],
      take: params.limit,
      where: {
        trip: {
          id: { not: params.excludeTripId },
          owner: params.owner,
          owner_id: params.ownerId,
          status: { not: 'CANCELLED' },
        },
      },
    });

    return groups.map((group) => group.category_id);
  }

  // Spec 144 rule 12: one statement; a group appears once (plan, series, split, transfer), newest first.
  async findCandidates(params: FindTripCandidatesParams): Promise<TripCandidateRecord[]> {
    const owners = Prisma.join(
      params.owners.map((access) => Prisma.sql`(${access.owner}::"OwnerType", ${access.ownerId})`),
    );
    const pattern = params.q ? `%${params.q.trim().replace(/[\\%_]/g, '\\$&')}%` : undefined;
    function text(description: Prisma.Sql, notes: Prisma.Sql): Prisma.Sql {
      return pattern
        ? Prisma.sql`AND (${foldedLike(description, pattern)} OR ${foldedLike(Prisma.sql`COALESCE(${notes}, '')`, pattern)})`
        : Prisma.empty;
    }
    function period(date: Prisma.Sql): Prisma.Sql {
      return Prisma.sql`AND ${date} BETWEEN ${params.from}::date AND ${params.to}::date`;
    }
    const [cursorDate, cursorId] = params.cursor ? params.cursor.split('|') : [];
    const after = params.cursor
      ? Prisma.sql`WHERE (c."d", c."group_id") < (${cursorDate}::date, ${cursorId})`
      : Prisma.empty;

    return this.db.client.$queryRaw<TripCandidateRecord[]>`
      WITH c AS (
        SELECT 'SINGLE' AS "group_type", t."id" AS "group_id", t."date" AS "d", t."description", t."value", t."currency",
               t."owner", t."owner_id", NULL::int AS "installment_count", NULL::text AS "frequency_unit",
               NULL::int AS "frequency_interval", t."projected", COALESCE(a."name", cc."title") AS "source_name"
        FROM "financial_transactions" t
        JOIN "financial_categories" cat ON cat."id" = t."category_id"
        LEFT JOIN "financial_accounts" a ON a."id" = t."account_id"
        LEFT JOIN "financial_credit_cards" cc ON cc."id" = t."credit_card_id"
        WHERE t."trip_id" IS NULL AND t."installment_plan_id" IS NULL AND t."recurrence_id" IS NULL
          AND t."split_id" IS NULL AND t."transfer_id" IS NULL AND t."stock_purchase_id" IS NULL
          AND t."external_lock" IS NULL AND cat."system_key" IS NULL
          AND (t."owner", t."owner_id") IN (${owners}) ${period(Prisma.sql`t."date"`)}
          ${text(Prisma.sql`t."description"`, Prisma.sql`t."notes"`)}
        UNION ALL
        SELECT 'INSTALLMENT_PLAN', p."id", p."date", p."description", p."total_value", p."currency", p."owner",
               p."owner_id", p."installment_count"::int, NULL, NULL, false, cc."title"
        FROM "financial_installment_plans" p
        LEFT JOIN "financial_credit_cards" cc ON cc."id" = p."credit_card_id"
        WHERE p."trip_id" IS NULL AND (p."owner", p."owner_id") IN (${owners}) ${period(Prisma.sql`p."date"`)}
          ${text(Prisma.sql`p."description"`, Prisma.sql`p."notes"`)}
        UNION ALL
        SELECT 'RECURRENCE', r."id", COALESCE(r."next_occurrence_date", r."end_date", r."start_date"), r."description",
               r."value", r."currency", r."owner", r."owner_id", NULL, r."frequency_unit"::text, r."frequency_interval",
               r."projected", COALESCE(a."name", cc."title")
        FROM "financial_recurrences" r
        LEFT JOIN "financial_accounts" a ON a."id" = r."account_id"
        LEFT JOIN "financial_credit_cards" cc ON cc."id" = r."credit_card_id"
        WHERE r."trip_id" IS NULL AND (r."owner", r."owner_id") IN (${owners})
          ${period(Prisma.sql`COALESCE(r."next_occurrence_date", r."end_date", r."start_date")`)}
          ${text(Prisma.sql`r."description"`, Prisma.sql`r."notes"`)}
        UNION ALL
        SELECT 'SPLIT', s."id", s."date", s."description",
               ABS((SELECT COALESCE(SUM(CASE WHEN x."type" = 'EXPENSE' THEN x."value" ELSE -x."value" END), 0)
                    FROM "financial_transactions" x WHERE x."split_id" = s."id"))::int,
               s."currency", s."owner", s."owner_id", NULL, NULL, NULL, false, COALESCE(a."name", cc."title")
        FROM "financial_splits" s
        LEFT JOIN "financial_accounts" a ON a."id" = s."account_id"
        LEFT JOIN "financial_credit_cards" cc ON cc."id" = s."credit_card_id"
        WHERE s."trip_id" IS NULL AND s."recurrence_id" IS NULL AND s."stock_purchase_id" IS NULL
          AND (s."owner", s."owner_id") IN (${owners}) ${period(Prisma.sql`s."date"`)}
          ${text(Prisma.sql`s."description"`, Prisma.sql`s."notes"`)}
        UNION ALL
        SELECT 'TRANSFER', tr."id", tr."date_out", tr."description", tr."amount_out", tr."currency_out", o."owner",
               o."owner_id", NULL, NULL, NULL, false, a."name"
        FROM "financial_transfers" tr
        JOIN LATERAL (SELECT x."owner", x."owner_id" FROM "financial_transactions" x WHERE x."transfer_id" = tr."id" LIMIT 1) o ON true
        LEFT JOIN "financial_accounts" a ON a."id" = tr."from_account_id"
        WHERE tr."trip_id" IS NULL AND tr."recurrence_id" IS NULL AND (o."owner", o."owner_id") IN (${owners})
          ${period(Prisma.sql`tr."date_out"`)}
          ${text(Prisma.sql`tr."description"`, Prisma.sql`tr."notes"`)}
      )
      SELECT c."group_type", c."group_id", c."d", c."description", c."value", c."currency", c."owner", c."owner_id",
             c."installment_count", c."frequency_unit", c."frequency_interval", c."projected", c."source_name"
      FROM c ${after}
      ORDER BY c."d" DESC, c."group_id" DESC
      LIMIT ${params.limit + 1}`;
  }

  async findGroups(refs: TripLinkRefs[]): Promise<TripGroupRecord[]> {
    const client = this.db.client;
    function header(group_type: string, row: HeaderRow): TripGroupRecord {
      return {
        external_lock: false,
        group_id: row.id,
        group_type,
        owner: row.owner,
        owner_id: row.owner_id,
        stock_purchase: false,
        system_row: false,
        trip_booking_id: row.trip_booking_id,
        trip_id: row.trip_id,
      };
    }
    const headerSelect = {
      id: true,
      owner: true,
      owner_id: true,
      trip_booking_id: true,
      trip_id: true,
    } as const;
    const singles = idsOf(refs, 'SINGLE');
    const plans = idsOf(refs, 'INSTALLMENT_PLAN');
    const series = idsOf(refs, 'RECURRENCE');
    const splits = idsOf(refs, 'SPLIT');
    const transfers = idsOf(refs, 'TRANSFER');
    const [rows, planRows, seriesRows, splitRows, transferRows] = await Promise.all([
      singles.length
        ? client.financialTransaction.findMany({
            select: {
              category: { select: { system_key: true } },
              external_lock: true,
              ...headerSelect,
              stock_purchase_id: true,
            },
            where: { id: { in: singles } },
          })
        : [],
      plans.length
        ? client.financialInstallmentPlan.findMany({
            select: headerSelect,
            where: { id: { in: plans } },
          })
        : [],
      series.length
        ? client.financialRecurrence.findMany({
            select: headerSelect,
            where: { id: { in: series } },
          })
        : [],
      splits.length
        ? client.financialSplit.findMany({
            select: { ...headerSelect, stock_purchase_id: true },
            where: { id: { in: splits } },
          })
        : [],
      transfers.length
        ? client.financialTransaction.findMany({
            distinct: ['transfer_id'],
            select: { owner: true, owner_id: true, transfer_id: true, trip_id: true },
            where: { transfer_id: { in: transfers } },
          })
        : [],
    ]);
    const transferTrips = transfers.length
      ? await client.financialTransfer.findMany({
          select: { id: true, trip_id: true },
          where: { id: { in: transfers } },
        })
      : [];
    const tripOfTransfer = new Map(transferTrips.map((row) => [row.id, row.trip_id]));

    return [
      ...rows.map(
        (row): TripGroupRecord => ({
          external_lock: row.external_lock !== null,
          group_id: row.id,
          group_type: 'SINGLE',
          owner: row.owner,
          owner_id: row.owner_id,
          stock_purchase: row.stock_purchase_id !== null,
          system_row:
            row.category.system_key !== null &&
            !GROUP_SYSTEM_KEYS.includes(row.category.system_key),
          trip_booking_id: row.trip_booking_id,
          trip_id: row.trip_id,
        }),
      ),
      ...planRows.map((row) => header('INSTALLMENT_PLAN', row)),
      ...seriesRows.map((row) => header('RECURRENCE', row)),
      ...splitRows.map(
        (row): TripGroupRecord => ({
          ...header('SPLIT', row),
          stock_purchase: row.stock_purchase_id !== null,
        }),
      ),
      ...transferRows.map(
        (row): TripGroupRecord => ({
          external_lock: false,
          group_id: row.transfer_id as string,
          group_type: 'TRANSFER',
          owner: row.owner,
          owner_id: row.owner_id,
          stock_purchase: false,
          system_row: false,
          trip_booking_id: null,
          trip_id: tripOfTransfer.get(row.transfer_id as string) ?? null,
        }),
      ),
    ];
  }

  async findRowById(tripId: string, rowId: string): Promise<null | TripRowRecord> {
    return this.db.client.financialTransaction.findFirst({
      select: ROW_SELECT,
      where: { id: rowId, trip_id: tripId },
    }) as Promise<null | TripRowRecord>;
  }

  async findRows(tripId: string): Promise<TripRowRecord[]> {
    return this.db.client.financialTransaction.findMany({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      select: ROW_SELECT,
      where: { trip_id: tripId },
    }) as Promise<TripRowRecord[]>;
  }

  // Spec 148: the rows of several trips in ONE read.
  async findRowsByTrips(tripIds: string[]): Promise<({ trip_id: string } & TripRowRecord)[]> {
    return this.db.client.financialTransaction.findMany({
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      select: { ...ROW_SELECT, trip_id: true },
      where: { trip_id: { in: tripIds } },
    }) as Promise<({ trip_id: string } & TripRowRecord)[]>;
  }

  // Spec 144 rules 2 and 13: the header and every row of each group in ONE transaction; a group that got a trip
  // meanwhile rolls everything back.
  async linkGroups(
    tripId: string,
    refs: TripLinkRefs[],
    bookingId?: string,
  ): Promise<null | number> {
    const plans = idsOf(refs, 'INSTALLMENT_PLAN');
    const series = idsOf(refs, 'RECURRENCE');
    const splits = idsOf(refs, 'SPLIT');
    const transfers = idsOf(refs, 'TRANSFER');
    const singles = idsOf(refs, 'SINGLE');
    // Spec 151: a booking link also takes a group already in this trip that has no booking.
    const data = bookingId ? { trip_booking_id: bookingId, trip_id: tripId } : { trip_id: tripId };
    const tripData = { trip_id: tripId };
    const eligible = bookingId
      ? { OR: [{ trip_id: null }, { trip_booking_id: null, trip_id: tripId }] }
      : { trip_id: null };

    try {
      return await this.db.client.$transaction(async (tx) => {
        const headers: [number, number][] = [];

        if (plans.length) {
          headers.push([
            plans.length,
            (
              await tx.financialInstallmentPlan.updateMany({
                data,
                where: { id: { in: plans }, ...eligible },
              })
            ).count,
          ]);
        }
        if (series.length) {
          headers.push([
            series.length,
            (
              await tx.financialRecurrence.updateMany({
                data,
                where: { id: { in: series }, ...eligible },
              })
            ).count,
          ]);
          await tx.financialSplit.updateMany({
            data,
            where: { recurrence_id: { in: series }, ...eligible },
          });
          await tx.financialTransfer.updateMany({
            data: tripData,
            where: { recurrence_id: { in: series }, trip_id: null },
          });
        }
        if (splits.length) {
          headers.push([
            splits.length,
            (
              await tx.financialSplit.updateMany({
                data,
                where: { id: { in: splits }, ...eligible },
              })
            ).count,
          ]);
        }
        if (transfers.length) {
          headers.push([
            transfers.length,
            (
              await tx.financialTransfer.updateMany({
                data: tripData,
                where: { id: { in: transfers }, trip_id: null },
              })
            ).count,
          ]);
        }

        if (headers.some(([expected, done]) => expected !== done)) {
          throw new TripConflict();
        }

        if (singles.length) {
          const done = await tx.financialTransaction.updateMany({
            data,
            where: { id: { in: singles }, ...eligible },
          });

          if (done.count !== singles.length) {
            throw new TripConflict();
          }
        }

        const grouped: Prisma.FinancialTransactionWhereInput[] = [
          ...(plans.length ? [{ installment_plan_id: { in: plans } }] : []),
          ...(series.length
            ? [
                { recurrence_id: { in: series } },
                { split: { recurrence_id: { in: series } } },
                { transfer: { recurrence_id: { in: series } } },
              ]
            : []),
          ...(splits.length ? [{ split_id: { in: splits } }] : []),
          ...(transfers.length ? [{ transfer_id: { in: transfers } }] : []),
        ];
        const rows = grouped.length
          ? (
              await tx.financialTransaction.updateMany({
                data,
                where: bookingId
                  ? { AND: [{ OR: grouped }, eligible] }
                  : { OR: grouped, trip_id: null },
              })
            ).count
          : 0;

        return rows + singles.length;
      });
    } catch (error) {
      if (error instanceof TripConflict) {
        return null;
      }

      throw error;
    }
  }

  // Spec 151 FR 13: clears the booking of the group (header and rows); the trip link stays.
  async unlinkBookingGroup(bookingId: string, ref: TripLinkRefs): Promise<void> {
    const data = { trip_booking_id: null };
    const where = { trip_booking_id: bookingId };

    await this.db.client.$transaction(async (tx) => {
      switch (ref.group_type) {
        case 'INSTALLMENT_PLAN':
          await tx.financialInstallmentPlan.updateMany({
            data,
            where: { ...where, id: ref.group_id },
          });
          await tx.financialTransaction.updateMany({
            data,
            where: { ...where, installment_plan_id: ref.group_id },
          });
          break;
        case 'RECURRENCE':
          await tx.financialRecurrence.updateMany({ data, where: { ...where, id: ref.group_id } });
          await tx.financialSplit.updateMany({
            data,
            where: { ...where, recurrence_id: ref.group_id },
          });
          await tx.financialTransaction.updateMany({
            data,
            where: { ...where, recurrence_id: ref.group_id },
          });
          break;
        case 'SPLIT':
          await tx.financialSplit.updateMany({ data, where: { ...where, id: ref.group_id } });
          await tx.financialTransaction.updateMany({
            data,
            where: { ...where, split_id: ref.group_id },
          });
          break;
        default:
          await tx.financialTransaction.updateMany({ data, where: { ...where, id: ref.group_id } });
      }
    });
  }

  // Rule 14. The group's header follows the scope: ONLY_THIS clears the row; THIS_AND_NEXT clears this row and the
  // later ones (a series header too, so later occurrences are born without trip; a plan keeps its trip); ALL clears the
  // group and every row.
  async unlinkRow(tripId: string, rowId: string, scope: string): Promise<boolean> {
    const row = await this.db.client.financialTransaction.findFirst({
      select: {
        id: true,
        installment_number: true,
        installment_plan_id: true,
        occurrence_number: true,
        recurrence_id: true,
        split_id: true,
        transfer_id: true,
      },
      where: { id: rowId, trip_id: tripId },
    });

    if (!row) {
      return false;
    }

    const data = { trip_booking_id: null, trip_id: null };
    // Transfers have no booking.
    const tripOnly = { trip_id: null };

    await this.db.client.$transaction(async (tx) => {
      if (row.split_id) {
        await tx.financialSplit.updateMany({ data, where: { id: row.split_id, trip_id: tripId } });
        await tx.financialTransaction.updateMany({
          data,
          where: { split_id: row.split_id, trip_id: tripId },
        });

        return;
      }
      if (row.transfer_id) {
        await tx.financialTransfer.updateMany({
          data: tripOnly,
          where: { id: row.transfer_id, trip_id: tripId },
        });
        await tx.financialTransaction.updateMany({
          data,
          where: { transfer_id: row.transfer_id, trip_id: tripId },
        });

        return;
      }
      if (row.installment_plan_id && row.installment_number !== null) {
        const planId = row.installment_plan_id;

        if (scope === 'ALL') {
          await tx.financialInstallmentPlan.updateMany({
            data,
            where: { id: planId, trip_id: tripId },
          });
          await tx.financialTransaction.updateMany({
            data,
            where: { installment_plan_id: planId, trip_id: tripId },
          });
        } else if (scope === 'THIS_AND_NEXT') {
          await tx.financialTransaction.updateMany({
            data,
            where: {
              installment_number: { gte: row.installment_number },
              installment_plan_id: planId,
              trip_id: tripId,
            },
          });
        } else {
          await tx.financialTransaction.updateMany({ data, where: { id: row.id } });
        }

        return;
      }
      if (row.recurrence_id && row.occurrence_number !== null) {
        const seriesId = row.recurrence_id;

        if (scope === 'ALL') {
          await tx.financialRecurrence.updateMany({
            data,
            where: { id: seriesId, trip_id: tripId },
          });
          await tx.financialTransaction.updateMany({
            data,
            where: { recurrence_id: seriesId, trip_id: tripId },
          });
        } else if (scope === 'THIS_AND_NEXT') {
          await tx.financialRecurrence.updateMany({
            data,
            where: { id: seriesId, trip_id: tripId },
          });
          await tx.financialTransaction.updateMany({
            data,
            where: {
              occurrence_number: { gte: row.occurrence_number },
              recurrence_id: seriesId,
              trip_id: tripId,
            },
          });
        } else {
          await tx.financialTransaction.updateMany({ data, where: { id: row.id } });
        }

        return;
      }

      await tx.financialTransaction.updateMany({ data, where: { id: row.id } });
    });

    return true;
  }

  // Section 4 (P10): the user's own rows, plans, series, splits and transfers in the family's trips lose the link.
  async unlinkUserFromFamilyTrips(userId: string, familyId: string): Promise<number> {
    const trips = await this.db.client.trip.findMany({
      select: { id: true },
      where: { owner: OwnerType.FAMILY, owner_id: familyId },
    });
    const tripIds = trips.map((trip) => trip.id);

    if (tripIds.length === 0) {
      return 0;
    }

    const mine = { owner: OwnerType.USER, owner_id: userId, trip_id: { in: tripIds } };
    const data = { trip_booking_id: null, trip_id: null };
    // Transfers have no booking.
    const tripOnly = { trip_id: null };

    return this.db.client.$transaction(async (tx) => {
      await tx.financialInstallmentPlan.updateMany({ data, where: mine });
      await tx.financialRecurrence.updateMany({ data, where: mine });
      await tx.financialSplit.updateMany({ data, where: mine });
      await tx.financialTransfer.updateMany({
        data: tripOnly,
        where: {
          transactions: { some: { owner: OwnerType.USER, owner_id: userId } },
          trip_id: { in: tripIds },
        },
      });

      return (await tx.financialTransaction.updateMany({ data, where: mine })).count;
    });
  }
}
