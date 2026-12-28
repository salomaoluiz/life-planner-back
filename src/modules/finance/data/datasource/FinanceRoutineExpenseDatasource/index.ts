import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import {
  IFinanceRoutineExpenseDatasource,
  RoutineCandidateRecord,
  RoutineRowPageRecord,
  RoutineTotalsRecord,
} from '@finance/data/repository/datasource/IFinanceRoutineExpenseDatasource';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  FindRoutineCandidatesParams,
  FindRoutineRowsPageParams,
  FindRoutineSuggestionsParams,
  FindRoutineTotalsParams,
} from '@finance/domain/repository';
import { Database } from '@shared/infra/db/Database';

interface CandidateFilters {
  from: string;
  owners: OwnerAccess[];
  q?: string;
  routineId: string;
  to: string;
}

function foldedLike(column: Prisma.Sql, pattern: string): Prisma.Sql {
  return Prisma.sql`immutable_unaccent(lower(${column})) ILIKE immutable_unaccent(lower(${pattern}))`;
}
function ownerPairs(owners: OwnerAccess[]): Prisma.Sql {
  return owners.length
    ? Prisma.sql`IN (${Prisma.join(
        owners.map((access) => Prisma.sql`(${access.owner}::"OwnerType", ${access.ownerId})`),
      )})`
    : Prisma.sql`IN (SELECT NULL::"OwnerType", NULL::text WHERE false)`;
}

// Spec 187 FR 7-9: the groups the routine can take, one row per group (single row, plan, series, split). Rows already
// linked to THIS routine are out; rows linked to another routine are in (they move). Never transfers, stock purchases,
// external locks or system categories. The columns `category_id` and `key` feed the suggestions.
function candidatesSql(filters: CandidateFilters): Prisma.Sql {
  const owners = ownerPairs(filters.owners);
  const pattern = filters.q?.trim()
    ? `%${filters.q.trim().replace(/[\\%_]/g, '\\$&')}%`
    : undefined;
  function text(description: Prisma.Sql, notes: Prisma.Sql, category?: string): Prisma.Sql {
    if (!pattern) {
      return Prisma.empty;
    }

    const matchers = [
      foldedLike(description, pattern),
      foldedLike(Prisma.sql`COALESCE(${notes}, '')`, pattern),
    ];

    if (category) {
      matchers.push(
        foldedLike(Prisma.sql`cat."name"`, pattern),
        foldedLike(Prisma.sql`COALESCE(par."name", '')`, pattern),
      );
    }

    return Prisma.sql`AND (${Prisma.join(matchers, ' OR ')})`;
  }
  function period(date: Prisma.Sql): Prisma.Sql {
    return Prisma.sql`AND ${date} BETWEEN ${filters.from}::date AND ${filters.to}::date`;
  }
  function key(column: string): Prisma.Sql {
    return Prisma.sql`lower(immutable_unaccent(trim(${Prisma.raw(column)})))`;
  }

  return Prisma.sql`
    SELECT 'SINGLE' AS "group_type", t."id" AS "group_id", t."date" AS "d", t."description", t."value", t."currency",
           t."owner", t."owner_id", NULL::int AS "installment_count", NULL::text AS "frequency_unit",
           NULL::int AS "frequency_interval", t."projected", COALESCE(a."name", cc."title") AS "source_name",
           t."category_id", t."type"::text AS "kind", t."routine_id", ${key('t."description"')} AS "key"
    FROM "financial_transactions" t
    JOIN "financial_categories" cat ON cat."id" = t."category_id"
    LEFT JOIN "financial_categories" par ON par."id" = cat."parent_id"
    LEFT JOIN "financial_accounts" a ON a."id" = t."account_id"
    LEFT JOIN "financial_credit_cards" cc ON cc."id" = t."credit_card_id"
    WHERE t."routine_id" IS DISTINCT FROM ${filters.routineId} AND t."installment_plan_id" IS NULL
      AND t."recurrence_id" IS NULL AND t."split_id" IS NULL AND t."transfer_id" IS NULL
      AND t."stock_purchase_id" IS NULL AND t."external_lock" IS NULL AND cat."system_key" IS NULL
      AND (t."owner", t."owner_id") ${owners} ${period(Prisma.sql`t."date"`)}
      ${text(Prisma.sql`t."description"`, Prisma.sql`t."notes"`, 'category')}
    UNION ALL
    SELECT 'INSTALLMENT_PLAN', p."id", p."date", p."description", p."total_value", p."currency", p."owner",
           p."owner_id", p."installment_count"::int, NULL, NULL, false, cc."title", p."category_id", 'EXPENSE',
           p."routine_id", ${key('p."description"')}
    FROM "financial_installment_plans" p
    JOIN "financial_categories" cat ON cat."id" = p."category_id"
    LEFT JOIN "financial_categories" par ON par."id" = cat."parent_id"
    LEFT JOIN "financial_credit_cards" cc ON cc."id" = p."credit_card_id"
    WHERE p."routine_id" IS DISTINCT FROM ${filters.routineId} AND (p."owner", p."owner_id") ${owners}
      ${period(Prisma.sql`p."date"`)}
      ${text(Prisma.sql`p."description"`, Prisma.sql`p."notes"`, 'category')}
    UNION ALL
    SELECT 'RECURRENCE', r."id", COALESCE(r."next_occurrence_date", r."end_date", r."start_date"), r."description",
           r."value", r."currency", r."owner", r."owner_id", NULL, r."frequency_unit"::text, r."frequency_interval",
           r."projected", COALESCE(a."name", cc."title"), r."category_id", r."type"::text, r."routine_id",
           ${key('r."description"')}
    FROM "financial_recurrences" r
    JOIN "financial_categories" cat ON cat."id" = r."category_id"
    LEFT JOIN "financial_categories" par ON par."id" = cat."parent_id"
    LEFT JOIN "financial_accounts" a ON a."id" = r."account_id"
    LEFT JOIN "financial_credit_cards" cc ON cc."id" = r."credit_card_id"
    WHERE r."routine_id" IS DISTINCT FROM ${filters.routineId} AND r."to_account_id" IS NULL
      AND (r."owner", r."owner_id") ${owners}
      ${period(Prisma.sql`COALESCE(r."next_occurrence_date", r."end_date", r."start_date")`)}
      ${text(Prisma.sql`r."description"`, Prisma.sql`r."notes"`, 'category')}
    UNION ALL
    SELECT 'SPLIT', s."id", s."date", s."description", ABS(net."total")::int, s."currency", s."owner", s."owner_id",
           NULL, NULL, NULL, false, COALESCE(a."name", cc."title"), NULL,
           CASE WHEN net."total" < 0 THEN 'INCOME' ELSE 'EXPENSE' END, s."routine_id", ${key('s."description"')}
    FROM "financial_splits" s
    CROSS JOIN LATERAL (
      SELECT COALESCE(SUM(CASE WHEN x."type" = 'EXPENSE' THEN x."value" ELSE -x."value" END), 0) AS "total"
      FROM "financial_transactions" x WHERE x."split_id" = s."id"
    ) net
    LEFT JOIN "financial_accounts" a ON a."id" = s."account_id"
    LEFT JOIN "financial_credit_cards" cc ON cc."id" = s."credit_card_id"
    WHERE s."routine_id" IS DISTINCT FROM ${filters.routineId} AND s."recurrence_id" IS NULL
      AND s."stock_purchase_id" IS NULL AND (s."owner", s."owner_id") ${owners}
      ${period(Prisma.sql`s."date"`)}
      ${text(Prisma.sql`s."description"`, Prisma.sql`s."notes"`)}`;
}
const SELECT_COLUMNS = Prisma.sql`c."group_type", c."group_id", c."d", c."description", c."value", c."currency",
  c."owner", c."owner_id", c."installment_count", c."frequency_unit", c."frequency_interval", c."projected",
  c."source_name", c."category_id", c."kind", rt."id" AS "current_routine_id"`;

// The name of the routine a group sits in now is returned only when the requester can read that routine.
function currentRoutineName(readable: OwnerAccess[]): Prisma.Sql {
  return readable.length
    ? Prisma.sql`CASE WHEN (rt."owner", rt."owner_id") ${ownerPairs(readable)} THEN rt."name" END`
    : Prisma.sql`NULL::text`;
}

// FR 14: dated up to today and (card row not projected, or account row paid).
function happenedSql(today: string): Prisma.Sql {
  return Prisma.sql`(t."date" <= ${today}::date AND ((t."credit_card_id" IS NOT NULL AND NOT t."projected")
    OR (t."credit_card_id" IS NULL AND t."paid" IS TRUE)))`;
}
const SIGNED = Prisma.sql`CASE t."type" WHEN 'EXPENSE' THEN t."value" ELSE -t."value" END`;

function monthBounds(month: string): { first: string; last: string } {
  const [year, number] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();

  return { first: `${month}-01`, last: `${month}-${String(lastDay).padStart(2, '0')}` };
}

@Injectable()
export class FinanceRoutineExpenseDatasource implements IFinanceRoutineExpenseDatasource {
  constructor(private readonly db: Database) {}

  // Spec 187: ONE statement per page, newest first, keyset on (date, group id), `limit + 1` rows.
  async findCandidates(params: FindRoutineCandidatesParams): Promise<RoutineCandidateRecord[]> {
    const [cursorDate, cursorId] = params.cursor ? params.cursor.split('|') : [];
    const after = params.cursor
      ? Prisma.sql`WHERE (c."d", c."group_id") < (${cursorDate}::date, ${cursorId})`
      : Prisma.empty;

    return this.db.client.$queryRaw<RoutineCandidateRecord[]>(Prisma.sql`
      WITH c AS (${candidatesSql(params)})
      SELECT ${SELECT_COLUMNS}, ${currentRoutineName(params.readableOwners)} AS "current_routine_name"
      FROM c LEFT JOIN "routines" rt ON rt."id" = c."routine_id"
      ${after}
      ORDER BY c."d" DESC, c."group_id" DESC
      LIMIT ${params.limit + 1}`);
  }

  // Spec 187 FR 9: ONE statement. `linked` = category and normalized description of the rows linked to the routine; a
  // candidate scores the linked rows that share its category plus the ones that share its description.
  async findSuggestions(params: FindRoutineSuggestionsParams): Promise<RoutineCandidateRecord[]> {
    return this.db.client.$queryRaw<RoutineCandidateRecord[]>(Prisma.sql`
      WITH linked AS (
        SELECT t."category_id", lower(immutable_unaccent(trim(t."description"))) AS "key"
        FROM "financial_transactions" t WHERE t."routine_id" = ${params.routineId}
      ),
      c AS (${candidatesSql({ ...params })}),
      scored AS (
        SELECT c.*,
               (SELECT COUNT(*) FROM linked l WHERE l."category_id" = c."category_id")
               + (SELECT COUNT(*) FROM linked l WHERE l."key" = c."key") AS "score"
        FROM c
      )
      SELECT ${SELECT_COLUMNS}, ${currentRoutineName(params.readableOwners)} AS "current_routine_name"
      FROM scored c LEFT JOIN "routines" rt ON rt."id" = c."routine_id"
      WHERE c."score" > 0
      ORDER BY c."score" DESC, c."d" DESC, c."group_id" DESC
      LIMIT ${params.limit}`);
  }

  // Spec 187 FR 14: ONE statement per page, date then id ascending, keyset on (date, id), the rows of the month.
  async findRowsPage(params: FindRoutineRowsPageParams): Promise<RoutineRowPageRecord[]> {
    const { first, last } = monthBounds(params.month);
    const [cursorDate, cursorId] = params.cursor ? params.cursor.split('|') : [];
    const after = params.cursor
      ? Prisma.sql`AND (t."date", t."id") > (${cursorDate}::date, ${cursorId})`
      : Prisma.empty;

    return this.db.client.$queryRaw<RoutineRowPageRecord[]>(Prisma.sql`
      SELECT t."id", t."date" AS "d", t."description", t."value", t."currency", t."type"::text AS "kind",
             t."category_id", t."routine_task_id", t."owner", t."owner_id", t."split_id", t."installment_plan_id",
             t."recurrence_id", t."installment_number", p."installment_count"::int AS "installment_count",
             t."occurrence_number", t."paid", t."projected", (t."credit_card_id" IS NOT NULL) AS "is_card_row",
             COALESCE(a."name", cc."title") AS "source_name"
      FROM "financial_transactions" t
      LEFT JOIN "financial_installment_plans" p ON p."id" = t."installment_plan_id"
      LEFT JOIN "financial_accounts" a ON a."id" = t."account_id"
      LEFT JOIN "financial_credit_cards" cc ON cc."id" = t."credit_card_id"
      WHERE t."routine_id" = ${params.routineId}
        AND t."date" BETWEEN ${first}::date AND ${last}::date ${after}
      ORDER BY t."date" ASC, t."id" ASC
      LIMIT ${params.limit + 1}`);
  }

  // Spec 187 FR 14-15: ONE statement. (a) BRL rows grouped by month, task and class; (b) foreign rows one by one.
  async findTotals(params: FindRoutineTotalsParams): Promise<RoutineTotalsRecord[]> {
    const happened = happenedSql(params.today);

    return this.db.client.$queryRaw<RoutineTotalsRecord[]>(Prisma.sql`
      SELECT 'B' AS "row_kind", to_char(t."date", 'YYYY-MM') AS "month", NULL::date AS "d",
             t."routine_task_id" AS "task_id", NULL::text AS "currency", ${happened} AS "happened",
             SUM(${SIGNED})::bigint AS "signed", COUNT(*)::bigint AS "cnt"
      FROM "financial_transactions" t
      WHERE t."routine_id" = ${params.routineId} AND t."currency" = 'BRL'
        AND t."date" BETWEEN ${params.from}::date AND ${params.to}::date
      GROUP BY to_char(t."date", 'YYYY-MM'), t."routine_task_id", ${happened}
      UNION ALL
      SELECT 'F', to_char(t."date", 'YYYY-MM'), t."date", t."routine_task_id", t."currency", ${happened},
             (${SIGNED})::bigint, 1::bigint
      FROM "financial_transactions" t
      WHERE t."routine_id" = ${params.routineId} AND t."currency" <> 'BRL'
        AND t."date" BETWEEN ${params.from}::date AND ${params.to}::date`);
  }
}
