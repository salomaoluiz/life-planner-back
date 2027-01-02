import { Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { insertComment } from '@routine/data/datasource/RoutineCommentDatasource/insert';
import {
  COMMENT_INCLUDE,
  CommentCountRow,
  CommentRow,
  CommentTotalsRow,
  IRoutineCommentDatasource,
} from '@routine/data/repository/datasource/IRoutineCommentDatasource';
import { CommentWrite } from '@routine/domain/repository';
import { Database } from '@shared/infra/db/Database';

function toDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

@Injectable()
export class RoutineCommentDatasource implements IRoutineCommentDatasource {
  constructor(private readonly db: Database) {}

  // ONE statement: the count and the unread flag of every occurrence of the pairs. The range min..max of the dates narrows the
  // scan, the caller keeps only the pairs it asked for.
  async countByOccurrences(
    pairs: { dueDate: string; taskId: string }[],
    viewerId: string,
  ): Promise<CommentCountRow[]> {
    if (pairs.length === 0) {
      return [];
    }

    const taskIds = Array.from(new Set(pairs.map((pair) => pair.taskId)));
    const dates = pairs.map((pair) => pair.dueDate).sort();

    return this.db.client.$queryRaw<CommentCountRow[]>(Prisma.sql`
      SELECT c."task_id", to_char(c."due_date", 'YYYY-MM-DD') AS "due_date", count(*)::int AS "count",
        COALESCE(bool_or(c."author_id" IS DISTINCT FROM ${viewerId}
          AND c."created_at" > COALESCE(r."last_read_at", '-infinity'::timestamptz)), false) AS "unread"
      FROM "routine_occurrence_comments" c
      LEFT JOIN "routine_occurrence_comment_reads" r
        ON r."task_id" = c."task_id" AND r."due_date" = c."due_date" AND r."user_id" = ${viewerId}
      WHERE c."task_id" = ANY(${taskIds}::text[])
        AND c."due_date" BETWEEN ${dates[0]}::date AND ${dates[dates.length - 1]}::date
      GROUP BY c."task_id", c."due_date", r."last_read_at"`);
  }

  async countByRoutines(routineIds: string[]): Promise<CommentTotalsRow[]> {
    if (routineIds.length === 0) {
      return [];
    }

    return this.db.client.$queryRaw<CommentTotalsRow[]>(Prisma.sql`
      SELECT t."routine_id", c."task_id", count(*)::int AS "count"
      FROM "routine_occurrence_comments" c
      JOIN "routine_tasks" t ON t."id" = c."task_id"
      WHERE t."routine_id" = ANY(${routineIds}::text[])
      GROUP BY t."routine_id", c."task_id"`);
  }

  async countForOccurrence(taskId: string, dueDate: string): Promise<number> {
    return this.db.client.routineOccurrenceComment.count({
      where: { due_date: toDay(dueDate), task_id: taskId },
    });
  }

  async create(input: CommentWrite, limit: number): Promise<CommentRow | null> {
    return this.db.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "routine_tasks" WHERE "id" = ${input.taskId} FOR UPDATE`;

      return insertComment(tx, input, limit);
    });
  }

  async delete(id: string): Promise<void> {
    await this.db.client.routineOccurrenceComment.deleteMany({ where: { id } });
  }

  async deleteReadsByMember(familyId: string, userId: string): Promise<void> {
    await this.db.client.$executeRaw`DELETE FROM "routine_occurrence_comment_reads" r
      USING "routine_tasks" t, "routines" o
      WHERE r."user_id" = ${userId} AND t."id" = r."task_id" AND o."id" = t."routine_id"
        AND o."owner" = 'FAMILY'::"OwnerType" AND o."owner_id" = ${familyId}`;
  }

  async findById(id: string): Promise<CommentRow | null> {
    return this.db.client.routineOccurrenceComment.findUnique({
      include: COMMENT_INCLUDE,
      where: { id },
    });
  }

  async findReadAt(taskId: string, dueDate: string, userId: string): Promise<Date | null> {
    const row = await this.db.client.routineOccurrenceCommentRead.findUnique({
      select: { last_read_at: true },
      where: {
        task_id_due_date_user_id: { due_date: toDay(dueDate), task_id: taskId, user_id: userId },
      },
    });

    return row?.last_read_at ?? null;
  }

  async list(taskId: string, dueDate: string): Promise<CommentRow[]> {
    return this.db.client.routineOccurrenceComment.findMany({
      include: COMMENT_INCLUDE,
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      where: { due_date: toDay(dueDate), task_id: taskId },
    });
  }

  async markRead(taskId: string, dueDate: string, userId: string, lastReadAt: Date): Promise<void> {
    await this.db.client.$executeRaw`INSERT INTO "routine_occurrence_comment_reads"
        ("task_id", "due_date", "user_id", "last_read_at")
      VALUES (${taskId}, ${dueDate}::date, ${userId}, ${lastReadAt})
      ON CONFLICT ("task_id", "due_date", "user_id")
      DO UPDATE SET "last_read_at" = GREATEST("routine_occurrence_comment_reads"."last_read_at", EXCLUDED."last_read_at")`;
  }

  async update(
    id: string,
    input: { body: string; editedAt: Date; mentions: string[] },
  ): Promise<CommentRow> {
    return this.db.client.$transaction(async (tx) => {
      await tx.routineOccurrenceCommentMention.deleteMany({ where: { comment_id: id } });

      return tx.routineOccurrenceComment.update({
        data: {
          body: input.body,
          edited_at: input.editedAt,
          mentions: { create: input.mentions.map((user_id) => ({ user_id })) },
        },
        include: COMMENT_INCLUDE,
        where: { id },
      });
    });
  }
}
