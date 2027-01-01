import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import {
  EarnedLineRow,
  HomePointsDbRow,
  IPointsUnitDatasource,
  IRoutinePointsDatasource,
  MarkTotalsRow,
  RedemptionRow,
  RedemptionSumRow,
  RewardRow,
  SettingsRow,
} from '@routine/data/repository/datasource/IRoutinePointsDatasource';
import { RoutineRedemptionResolution, RoutineRedemptionStatus } from '@routine/domain/enum';
import { nextMonthStart } from '@routine/domain/service/RoutinePointsGoal';
import { Database } from '@shared/infra/db/Database';

type Cursor = { date: string; id: string; kind: string };
type Tx = Prisma.TransactionClient;

// The exclusive upper bound for `created_at` of a month whose last day is `to`.
function nextMonthStartOf(to: string): string {
  return new Date(Date.parse(`${to}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
}

// The marks of the family (FAMILY routines of the family) that earned points.
function FAMILY_MARKS(familyId: string): Prisma.Sql {
  return Prisma.sql`FROM "routine_task_marks" m
  JOIN "routine_tasks" t ON t."id" = m."task_id"
  JOIN "routines" r ON r."id" = t."routine_id"
  WHERE r."owner" = 'FAMILY'::"OwnerType" AND r."owner_id" = ${familyId} AND m."points" IS NOT NULL`;
}
function unitOf(tx: Tx): IPointsUnitDatasource {
  return {
    archiveReward: async (id, at) => {
      await tx.routineReward.update({ data: { archived_at: at }, where: { id } });
    },
    // The three sums of ONE member in ONE statement.
    availableOf: async (familyId, userId) => {
      const rows = await tx.$queryRaw<
        { earned: number; reserved: number; spent: number }[]
      >(Prisma.sql`
        SELECT
          (SELECT COALESCE(SUM(m."points"), 0)::int ${FAMILY_MARKS(familyId)} AND m."done_by_id" = ${userId}) AS "earned",
          (SELECT COALESCE(SUM(d."points"), 0)::int FROM "routine_reward_redemptions" d
            WHERE d."family_id" = ${familyId} AND d."requested_by_id" = ${userId}
              AND d."status" = 'CONFIRMED'::"RoutineRedemptionStatus") AS "spent",
          (SELECT COALESCE(SUM(d."points"), 0)::int FROM "routine_reward_redemptions" d
            WHERE d."family_id" = ${familyId} AND d."requested_by_id" = ${userId}
              AND d."status" = 'REQUESTED'::"RoutineRedemptionStatus") AS "reserved"`);

      return rows[0] ?? { earned: 0, reserved: 0, spent: 0 };
    },
    clearGoal: async (familyId, updatedById, at) =>
      tx.routinePointsSettings.update({
        data: {
          goal_points: null,
          goal_reward: null,
          goal_updated_at: at,
          goal_updated_by_id: updatedById,
        },
        where: { family_id: familyId },
      }),
    countActiveRewards: async (familyId) =>
      tx.routineReward.count({ where: { archived_at: null, family_id: familyId } }),
    createRedemption: async (write) =>
      tx.routineRewardRedemption.create({
        data: {
          family_id: write.familyId,
          note: write.note,
          points: write.points,
          requested_by_id: write.requestedById,
          requested_by_name: write.requestedByName,
          reward_id: write.rewardId,
          reward_name: write.rewardName,
          status: RoutineRedemptionStatus.REQUESTED,
        },
      }),
    createReward: async (write, position) =>
      tx.routineReward.create({
        data: {
          created_by_id: write.createdById,
          description: write.description,
          family_id: write.familyId,
          name: write.name,
          name_key: write.nameKey,
          points: write.points,
          position,
        },
      }),
    findActiveRewardByKey: async (familyId, nameKey) =>
      tx.routineReward.findFirst({
        where: { archived_at: null, family_id: familyId, name_key: nameKey },
      }),
    findRedemption: async (id) => tx.routineRewardRedemption.findUnique({ where: { id } }),
    findReward: async (id) => tx.routineReward.findUnique({ where: { id } }),
    getSettings: async (familyId) =>
      tx.routinePointsSettings.findUniqueOrThrow({ where: { family_id: familyId } }),
    markGoalReached: async (familyId, month) => {
      const changed = await tx.$executeRaw`UPDATE "routine_points_settings"
        SET "goal_reached_month" = ${month}, "updated_at" = now()
        WHERE "family_id" = ${familyId} AND "goal_reached_month" IS DISTINCT FROM ${month}`;

      return changed > 0;
    },
    maxRewardPosition: async (familyId) => {
      const row = await tx.routineReward.aggregate({
        _max: { position: true },
        where: { family_id: familyId },
      });

      return row._max.position ?? 0;
    },
    monthEarned: async (familyId, month) => {
      const rows = await tx.$queryRaw<{ total: number }[]>(Prisma.sql`
        SELECT COALESCE(SUM(m."points"), 0)::int AS "total" ${FAMILY_MARKS(familyId)}
          AND m."done_on" >= ${`${month}-01`}::date AND m."done_on" < ${nextMonthStart(month)}::date`);

      return rows[0]?.total ?? 0;
    },
    resolveRedemption: async (id, patch) =>
      tx.routineRewardRedemption.update({
        data: {
          refuse_reason: patch.refuseReason,
          resolution: patch.resolution,
          resolved_at: patch.resolvedAt,
          resolved_by_id: patch.resolvedById,
          resolved_by_name: patch.resolvedByName,
          status: patch.status,
        },
        where: { id },
      }),
    // `enabled_at` and `enabled_by_id` are stored when turning on; turning off keeps every other column.
    setEnabled: async (familyId, enabled, by, at) =>
      tx.routinePointsSettings.update({
        data: enabled ? { enabled, enabled_at: at, enabled_by_id: by } : { enabled },
        where: { family_id: familyId },
      }),
    setGoal: async (familyId, goal, updatedById, at) =>
      tx.routinePointsSettings.update({
        data: {
          goal_points: goal.points,
          goal_reward: goal.reward,
          goal_updated_at: at,
          goal_updated_by_id: updatedById,
        },
        where: { family_id: familyId },
      }),
    updateReward: async (id, patch) =>
      tx.routineReward.update({
        data: {
          ...(patch.description === undefined ? {} : { description: patch.description }),
          ...(patch.name === undefined ? {} : { name: patch.name }),
          ...(patch.nameKey === undefined ? {} : { name_key: patch.nameKey }),
          ...(patch.points === undefined ? {} : { points: patch.points }),
        },
        where: { id },
      }),
  };
}

// Spec 189: the switch, goal, rewards and redemptions of a family. Uses `this.db.client`, so every call joins the ambient
// transaction of a write route.
@Injectable()
export class RoutinePointsDatasource implements IRoutinePointsDatasource {
  constructor(private readonly db: Database) {}

  async cancelOpenByMember(familyId: string, userId: string, at: Date): Promise<number> {
    const result = await this.db.client.routineRewardRedemption.updateMany({
      data: {
        resolution: RoutineRedemptionResolution.MEMBER_LEFT,
        resolved_at: at,
        status: RoutineRedemptionStatus.CANCELLED,
      },
      where: {
        family_id: familyId,
        requested_by_id: userId,
        status: RoutineRedemptionStatus.REQUESTED,
      },
    });

    return result.count;
  }

  async deleteByFamily(familyId: string): Promise<void> {
    await this.db.client.routineRewardRedemption.deleteMany({ where: { family_id: familyId } });
    await this.db.client.routineReward.deleteMany({ where: { family_id: familyId } });
    await this.db.client.routinePointsSettings.deleteMany({ where: { family_id: familyId } });
  }

  async deleteOpenByUser(userId: string): Promise<number> {
    const result = await this.db.client.routineRewardRedemption.deleteMany({
      where: { requested_by_id: userId, status: RoutineRedemptionStatus.REQUESTED },
    });

    return result.count;
  }

  async findRedemption(id: string): Promise<null | RedemptionRow> {
    return this.db.client.routineRewardRedemption.findUnique({ where: { id } });
  }

  async findReward(id: string): Promise<null | RewardRow> {
    return this.db.client.routineReward.findUnique({ where: { id } });
  }

  async findSettingsByFamilies(familyIds: string[]): Promise<SettingsRow[]> {
    if (familyIds.length === 0) {
      return [];
    }

    return this.db.client.routinePointsSettings.findMany({
      where: { family_id: { in: familyIds } },
    });
  }

  // Earned marks of the member in [from, to], newest first, keyset after the cursor (merged order: date desc, EARNED before
  // REDEMPTION, id desc).
  async readEarnedLines(input: {
    cursor?: Cursor;
    familyId: string;
    from: string;
    limit: number;
    to: string;
    userId: string;
  }): Promise<EarnedLineRow[]> {
    const { cursor } = input;
    const after = cursor
      ? Prisma.sql`AND (m."done_on" < ${cursor.date}::date OR (m."done_on" = ${cursor.date}::date AND ${cursor.kind === 'EARNED'}::boolean AND m."id" < ${cursor.id}))`
      : Prisma.empty;

    return this.db.client.$queryRaw<EarnedLineRow[]>(Prisma.sql`
      SELECT m."id", m."done_on", m."points", m."task_id", t."name" AS "task_name", r."name" AS "routine_name", m."weight",
        CASE WHEN m."turn_user_id" IS NOT NULL AND m."turn_user_id" <> m."done_by_id" THEN tu."name" END AS "covered_user_name"
      FROM "routine_task_marks" m
      JOIN "routine_tasks" t ON t."id" = m."task_id"
      JOIN "routines" r ON r."id" = t."routine_id"
      LEFT JOIN "users" tu ON tu."id" = m."turn_user_id"
      WHERE r."owner" = 'FAMILY'::"OwnerType" AND r."owner_id" = ${input.familyId} AND m."points" IS NOT NULL
        AND m."done_by_id" = ${input.userId}
        AND m."done_on" >= ${input.from}::date AND m."done_on" <= ${input.to}::date
        ${after}
      ORDER BY m."done_on" DESC, m."id" DESC
      LIMIT ${input.limit}`);
  }

  // ONE statement: per family with points on, its goal, what was earned in the month (only with a goal) and the open requests
  // of other members the user can answer.
  async readHomePoints(input: {
    familyIds: string[];
    month: string;
    userId: string;
  }): Promise<HomePointsDbRow[]> {
    if (input.familyIds.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<HomePointsDbRow[]>(Prisma.sql`
      SELECT s."family_id", s."goal_points", s."goal_reward", s."goal_reached_month",
        CASE WHEN s."goal_points" IS NULL THEN 0 ELSE (
          SELECT COALESCE(SUM(m."points"), 0)::int
          FROM "routine_task_marks" m
          JOIN "routine_tasks" t ON t."id" = m."task_id"
          JOIN "routines" r ON r."id" = t."routine_id"
          WHERE r."owner" = 'FAMILY'::"OwnerType" AND r."owner_id" = s."family_id" AND m."points" IS NOT NULL
            AND m."done_on" >= ${`${input.month}-01`}::date AND m."done_on" < ${nextMonthStart(input.month)}::date
        ) END AS "earned",
        (SELECT count(*)::int FROM "routine_reward_redemptions" d
          WHERE d."family_id" = s."family_id" AND d."status" = 'REQUESTED'::"RoutineRedemptionStatus"
            AND d."requested_by_id" IS DISTINCT FROM ${input.userId}) AS "to_answer"
      FROM "routine_points_settings" s
      WHERE s."family_id" = ANY(${input.familyIds}::text[]) AND s."enabled"`);
  }

  // Month summary of the member (first ledger page): earned and spent in the month, reserved right now.
  async readLedgerSummary(input: {
    familyId: string;
    from: string;
    to: string;
    userId: string;
  }): Promise<{ earned: number; reserved: number; spent: number }> {
    const rows = await this.db.client.$queryRaw<
      { earned: number; reserved: number; spent: number }[]
    >(Prisma.sql`
      SELECT
        (SELECT COALESCE(SUM(m."points"), 0)::int ${FAMILY_MARKS(input.familyId)}
          AND m."done_by_id" = ${input.userId}
          AND m."done_on" >= ${input.from}::date AND m."done_on" <= ${input.to}::date) AS "earned",
        (SELECT COALESCE(SUM(d."points"), 0)::int FROM "routine_reward_redemptions" d
          WHERE d."family_id" = ${input.familyId} AND d."requested_by_id" = ${input.userId}
            AND d."status" = 'CONFIRMED'::"RoutineRedemptionStatus"
            AND d."created_at" >= ${input.from}::date AND d."created_at" < (${input.to}::date + 1)) AS "spent",
        (SELECT COALESCE(SUM(d."points"), 0)::int FROM "routine_reward_redemptions" d
          WHERE d."family_id" = ${input.familyId} AND d."requested_by_id" = ${input.userId}
            AND d."status" = 'REQUESTED'::"RoutineRedemptionStatus") AS "reserved"`);

    return rows[0] ?? { earned: 0, reserved: 0, spent: 0 };
  }

  // ONE statement (GROUPING SETS): per member the points earned in all time and in the month, per month the points of the
  // requested months. Only marks that earned points count.
  async readMarksTotals(input: {
    familyId: string;
    month: string;
    months: string[];
  }): Promise<MarkTotalsRow[]> {
    return this.db.client.$queryRaw<MarkTotalsRow[]>(Prisma.sql`
      SELECT m."done_by_id" AS "user_id", to_char(m."done_on", 'YYYY-MM') AS "month",
        SUM(m."points")::int AS "points",
        (SUM(m."points") FILTER (WHERE m."done_on" >= ${`${input.month}-01`}::date AND m."done_on" < ${nextMonthStart(input.month)}::date))::int AS "this_month"
      ${FAMILY_MARKS(input.familyId)}
      GROUP BY GROUPING SETS ((m."done_by_id"), (to_char(m."done_on", 'YYYY-MM')))
      HAVING GROUPING(m."done_by_id") = 0 OR to_char(m."done_on", 'YYYY-MM') = ANY(${input.months}::text[])`);
  }

  async readOpenRequests(familyId: string): Promise<RedemptionRow[]> {
    return this.db.client.routineRewardRedemption.findMany({
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { family_id: familyId, status: RoutineRedemptionStatus.REQUESTED },
    });
  }

  async readRedemptionLines(input: {
    cursor?: Cursor;
    familyId: string;
    from: string;
    limit: number;
    to: string;
    userId: string;
  }): Promise<RedemptionRow[]> {
    const { cursor } = input;
    const from = new Date(`${input.from}T00:00:00.000Z`);
    const to = new Date(`${nextMonthStartOf(input.to)}T00:00:00.000Z`);
    const day = cursor ? new Date(`${cursor.date}T00:00:00.000Z`) : null;
    const dayEnd = day ? new Date(day.getTime() + 86_400_000) : null;

    return this.db.client.routineRewardRedemption.findMany({
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take: input.limit,
      where: {
        created_at: { gte: from, lt: to },
        family_id: input.familyId,
        requested_by_id: input.userId,
        // After the cursor in the merged order: an earlier day, or the same day after an EARNED line / an earlier id.
        ...(cursor && day && dayEnd
          ? {
              OR: [
                { created_at: { lt: day } },
                cursor.kind === 'EARNED'
                  ? { created_at: { gte: day, lt: dayEnd } }
                  : { created_at: { gte: day, lt: dayEnd }, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
    });
  }

  // Sums by requester and status (REQUESTED and CONFIRMED only), ONE grouped statement.
  async readRedemptionSums(familyId: string): Promise<RedemptionSumRow[]> {
    const rows = await this.db.client.routineRewardRedemption.groupBy({
      _sum: { points: true },
      by: ['requested_by_id', 'status'],
      where: {
        family_id: familyId,
        status: { in: [RoutineRedemptionStatus.CONFIRMED, RoutineRedemptionStatus.REQUESTED] },
      },
    });

    return rows.map((row) => ({
      points: row._sum.points ?? 0,
      requested_by_id: row.requested_by_id,
      status: row.status,
    }));
  }

  async readRewards(familyId: string): Promise<RewardRow[]> {
    return this.db.client.routineReward.findMany({
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      where: { archived_at: null, family_id: familyId },
    });
  }

  // The settings row is created disabled when absent, then locked `FOR UPDATE` before the work reads anything.
  async withLock<T>(
    familyId: string,
    work: (unit: IPointsUnitDatasource) => Promise<T>,
  ): Promise<T> {
    return this.db.client.$transaction(async (tx) => {
      await tx.routinePointsSettings.upsert({
        create: { family_id: familyId },
        update: {},
        where: { family_id: familyId },
      });
      await tx.$queryRaw`SELECT "family_id" FROM "routine_points_settings" WHERE "family_id" = ${familyId} FOR UPDATE`;

      return work(unitOf(tx));
    });
  }
}
