import { Injectable } from '@nestjs/common';

import { NotificationDelivery, Prisma } from '@db/client';
import {
  CommentItemRow,
  DeliveryWithContext,
  DeliveryWrite,
  INotificationDatasource,
  NoticePageRow,
  NoticeWrite,
  NotificationWithItems,
  ResendRow,
  SwapRequestDeliveryRow,
} from '@notification/data/repository/datasource/INotificationDatasource';
import { NOTICE_ITEMS_LIMIT } from '@notification/domain/service/NoticeCursor';
import { Database } from '@shared/infra/db/Database';

function DAY(localDate: string) {
  return new Date(`${localDate}T00:00:00.000Z`);
}
// The center page reads only the columns its response shows (the full item row doubled the read time).
const PAGE_ITEMS = {
  _count: { select: { items: true } },
  items: {
    orderBy: { position: 'asc' },
    select: { due_date: true, route: true, snapshot: true, state: true, type: true },
    take: NOTICE_ITEMS_LIMIT,
  },
} satisfies Prisma.NotificationInclude;
const FINAL_STATES = ['DELIVERED', 'SENT', 'FAILED', 'INVALID'] as const;

@Injectable()
export class NotificationDatasource implements INotificationDatasource {
  constructor(private readonly db: Database) {}

  async applyResends(
    ids: string[],
    resendCounts: number[],
    nextAttemptAts: Date[],
    sents: boolean[],
    now: Date,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }

    await this.db.client.$executeRaw(Prisma.sql`
      UPDATE "notification_deliveries" d
      SET "resend_count" = v."resend_count", "next_attempt_at" = v."next_attempt_at",
        "sent_at" = CASE WHEN v."sent" THEN ${now}::timestamptz ELSE d."sent_at" END
      FROM unnest(${ids}::text[], ${resendCounts}::int[], ${nextAttemptAts}::timestamptz[], ${sents}::boolean[])
        AS v("id", "resend_count", "next_attempt_at", "sent")
      WHERE d."id" = v."id" AND d."status" = 'SENT'
    `);
  }

  async cleanup(
    noticeCutoff: Date,
    deliveryCutoff: Date,
  ): Promise<{ deliveries: number; notices: number }> {
    const deliveries = await this.db.client.notificationDelivery.deleteMany({
      where: { created_at: { lt: deliveryCutoff }, status: { in: [...FINAL_STATES] } },
    });
    const notices = await this.db.client.notification.deleteMany({
      where: { created_at: { lt: noticeCutoff } },
    });

    return { deliveries: deliveries.count, notices: notices.count };
  }

  // Spec 131 FR 3: one UPDATE for the batch; only a `SENT` Web Push delivery moves, so an unknown id, a delivery already
  // confirmed and an Expo row are ignored.
  async confirmDeliveries(ids: string[], receivedAt: Date[], now: Date): Promise<number> {
    return this.db.client.$executeRaw(Prisma.sql`
      UPDATE "notification_deliveries" d
      SET "status" = 'DELIVERED',
        "delivered_at" = LEAST(GREATEST(v."received_at", d."created_at"), ${now}::timestamptz)
      FROM unnest(${ids}::text[], ${receivedAt}::timestamptz[]) AS v("id", "received_at")
      WHERE d."id" = v."id" AND d."status" = 'SENT'
        AND EXISTS (
          SELECT 1 FROM "notification_devices" dv WHERE dv."id" = d."device_id" AND dv."provider" = 'WEB_PUSH'
        )
    `);
  }

  // FR 10, 27: the notice, its items, one PENDING delivery per enabled device and `last_summary_on`, atomically.
  async create(write: NoticeWrite): Promise<NotificationWithItems> {
    return this.db.client.$transaction(async (tx) => {
      const created = await tx.notification.create({
        data: {
          body: write.body,
          kind: write.kind,
          local_date: DAY(write.local_date),
          title: write.title,
          user_id: write.user_id,
        },
      });

      await tx.notificationItem.createMany({
        data: write.items.map((item) => ({
          ...item,
          notification_id: created.id,
          user_id: write.user_id,
        })),
      });

      const notice = {
        ...created,
        items: await tx.notificationItem.findMany({
          orderBy: { position: 'asc' },
          where: { notification_id: created.id },
        }),
      };

      await tx.$executeRaw(Prisma.sql`
        INSERT INTO "notification_deliveries" ("id", "notification_id", "device_id", "next_attempt_at")
        SELECT gen_random_uuid()::text, ${notice.id}, d."id", ${write.push_at}
        FROM "notification_devices" d
        WHERE d."user_id" = ${write.user_id} AND d."enabled"
      `);

      if (write.summary_done) {
        await tx.notificationPreference.upsert({
          create: { last_summary_on: DAY(write.local_date), user_id: write.user_id },
          update: { last_summary_on: DAY(write.local_date) },
          where: { user_id: write.user_id },
        });
      }

      return notice;
    });
  }

  async deleteByUser(userId: string): Promise<number> {
    const [notices] = await this.db.client.$transaction([
      this.db.client.notification.deleteMany({ where: { user_id: userId } }),
      this.db.client.notificationDevice.deleteMany({ where: { user_id: userId } }),
      this.db.client.notificationFamilyPreference.deleteMany({ where: { user_id: userId } }),
      this.db.client.notificationPreference.deleteMany({ where: { user_id: userId } }),
    ]);

    return notices.count;
  }

  async deleteNotice(notificationId: string): Promise<void> {
    await this.db.client.notification.deleteMany({ where: { id: notificationId } });
  }

  async findCommentItemsByComment(commentId: string): Promise<CommentItemRow[]> {
    return this.db.client.notificationItem.findMany({
      select: { dedupe_key: true, notification_id: true, snapshot: true, user_id: true },
      where: {
        snapshot: { array_contains: commentId, path: ['commentIds'] },
        type: 'ROUTINE_COMMENT',
      },
    });
  }

  async findDeliveriesByIds(ids: string[]): Promise<DeliveryWithContext[]> {
    return this.db.client.notificationDelivery.findMany({
      include: {
        device: true,
        notification: { include: { items: { orderBy: { position: 'asc' }, take: 1 } } },
      },
      where: { id: { in: ids } },
    });
  }

  async findExistingKeys(userId: string, keys: string[]): Promise<string[]> {
    const rows = await this.db.client.notificationItem.findMany({
      distinct: ['dedupe_key'],
      select: { dedupe_key: true },
      where: { dedupe_key: { in: keys }, user_id: userId },
    });

    return rows.map((row) => row.dedupe_key);
  }

  async findKeys(userId: string, localDate: string): Promise<string[]> {
    const rows = await this.db.client.notificationItem.findMany({
      select: { dedupe_key: true },
      where: { notification: { local_date: DAY(localDate) }, user_id: userId },
    });

    return rows.map((row) => row.dedupe_key);
  }

  async findPage(query: {
    cursor?: { createdAt: Date; id: string };
    limit: number;
    module?: 'FINANCE' | 'STOCK';
    unread?: boolean;
    userId: string;
  }): Promise<NoticePageRow[]> {
    return this.db.client.notification.findMany({
      include: PAGE_ITEMS,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take: query.limit,
      where: {
        user_id: query.userId,
        ...(query.unread ? { read_at: null } : {}),
        ...(query.module ? { items: { some: { module: query.module } } } : {}),
        ...(query.cursor
          ? {
              OR: [
                { created_at: { lt: query.cursor.createdAt } },
                { created_at: query.cursor.createdAt, id: { lt: query.cursor.id } },
              ],
            }
          : {}),
      },
    });
  }

  // Spec 131 FR 5: the stop conditions that the database answers (a sibling delivery of the notice is DELIVERED, the notice
  // is read, any device of the user was seen after the notice) come back as one flag; the preferences are LEFT JOINed
  // because a user without a row uses the defaults. Expo rows never match (`provider`).
  async findDueResends(now: Date, limit: number): Promise<ResendRow[]> {
    return this.db.client.$queryRaw<ResendRow[]>(Prisma.sql`
      SELECT d."id", d."resend_count"::int AS "resend_count", n."local_date"::text AS "local_date",
        p."time_zone", p."quiet_start_minute"::int AS "quiet_start_minute", p."quiet_end_minute"::int AS "quiet_end_minute",
        (
          n."read_at" IS NOT NULL
          OR EXISTS (
            SELECT 1 FROM "notification_deliveries" s
            WHERE s."notification_id" = d."notification_id" AND s."status" = 'DELIVERED'
          )
          OR EXISTS (
            SELECT 1 FROM "notification_devices" seen
            WHERE seen."user_id" = n."user_id" AND seen."last_seen_at" > n."created_at"
          )
          OR (
            n."kind" = 'REMINDER' AND EXISTS (
              SELECT 1 FROM "notification_items" ev
              WHERE ev."notification_id" = n."id" AND (ev."snapshot"->>'eventAt')::timestamptz <= ${now}::timestamptz
            )
          )
        ) AS "stop"
      FROM "notification_deliveries" d
      JOIN "notification_devices" dev ON dev."id" = d."device_id" AND dev."enabled" AND dev."provider" = 'WEB_PUSH'
      JOIN "notifications" n ON n."id" = d."notification_id"
      LEFT JOIN "notification_preferences" p ON p."user_id" = n."user_id"
      WHERE d."status" = 'SENT' AND d."resend_count" < 3 AND d."next_attempt_at" <= ${now}
      ORDER BY d."next_attempt_at" ASC, d."id" ASC
      LIMIT ${limit}
    `);
  }

  // The window start is the last part of the dedupe key, so the newest key of the prefix is the newest window.
  async findLatestCommentItem(userId: string, keyPrefix: string): Promise<CommentItemRow | null> {
    return this.db.client.notificationItem.findFirst({
      orderBy: { dedupe_key: 'desc' },
      select: { dedupe_key: true, notification_id: true, snapshot: true, user_id: true },
      where: { dedupe_key: { startsWith: keyPrefix }, type: 'ROUTINE_COMMENT', user_id: userId },
    });
  }

  async findPendingDeliveries(now: Date, limit: number): Promise<DeliveryWithContext[]> {
    return this.db.client.notificationDelivery.findMany({
      include: {
        device: true,
        notification: { include: { items: { orderBy: { position: 'asc' }, take: 1 } } },
      },
      orderBy: [{ next_attempt_at: 'asc' }, { id: 'asc' }],
      take: limit,
      where: { device: { enabled: true }, next_attempt_at: { lte: now }, status: 'PENDING' },
    });
  }

  // Spec 177 FR 19: the PENDING deliveries whose notice has an item `swapEvent = REQUEST` (the snapshot is JSON).
  async findPendingSwapRequestDeliveries(limit: number): Promise<SwapRequestDeliveryRow[]> {
    const isRequest = {
      snapshot: { equals: 'REQUEST', path: ['swapEvent'] },
      type: 'ROUTINE_SWAP' as const,
    };

    return this.db.client.notificationDelivery.findMany({
      orderBy: [{ next_attempt_at: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        notification: { select: { items: { select: { snapshot: true }, where: isRequest } } },
      },
      take: limit,
      where: { notification: { items: { some: isRequest } }, status: 'PENDING' },
    });
  }

  async findSentTickets(
    olderThan: Date,
    newerThan: Date,
    limit: number,
  ): Promise<NotificationDelivery[]> {
    return this.db.client.notificationDelivery.findMany({
      orderBy: { sent_at: 'asc' },
      take: limit,
      where: {
        sent_at: { gt: newerThan, lt: olderThan },
        status: 'SENT',
        ticket_id: { not: null },
      },
    });
  }

  // One indexed statement: the ETag of the bell is built from it (FR 21, section 7).
  async getUnreadStats(
    userId: string,
  ): Promise<{ count: number; last_created_at: Date | null; last_read_at: Date | null }> {
    const [row] = await this.db.client.$queryRaw<
      { count: number; last_created_at: Date | null; last_read_at: Date | null }[]
    >(Prisma.sql`
      SELECT (count(*) FILTER (WHERE "read_at" IS NULL))::int AS "count",
        max("created_at") AS "last_created_at", max("read_at") AS "last_read_at"
      FROM "notifications" WHERE "user_id" = ${userId}
    `);

    return row ?? { count: 0, last_created_at: null, last_read_at: null };
  }

  async markAllRead(userId: string, before: Date, now: Date): Promise<void> {
    await this.db.client.notification.updateMany({
      data: { read_at: now },
      where: { created_at: { lte: before }, read_at: null, user_id: userId },
    });
  }

  // Keeps the first read time; the count tells whether the notice is the user's at all.
  async markRead(userId: string, id: string, now: Date): Promise<number> {
    return this.db.client.$executeRaw(Prisma.sql`
      UPDATE "notifications" SET "read_at" = COALESCE("read_at", ${now})
      WHERE "id" = ${id} AND "user_id" = ${userId}
    `);
  }

  async removeFamilyItems(userId: string | undefined, familyId: string): Promise<void> {
    const owned = userId ? Prisma.sql`AND "user_id" = ${userId}` : Prisma.empty;

    await this.db.client.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`
        DELETE FROM "notification_items"
        WHERE "owner" = 'FAMILY' AND "owner_id" = ${familyId} ${owned}
      `);
      await tx.$executeRaw(Prisma.sql`
        DELETE FROM "notifications" n
        WHERE NOT EXISTS (SELECT 1 FROM "notification_items" i WHERE i."notification_id" = n."id")
          ${userId ? Prisma.sql`AND n."user_id" = ${userId}` : Prisma.empty}
      `);
    });
  }

  async updateCommentNotice(
    notificationId: string,
    update: { body: string; snapshot: Prisma.InputJsonValue; title: string },
  ): Promise<void> {
    await this.db.client.$transaction(async (tx) => {
      await tx.notification.update({
        data: { body: update.body, title: update.title },
        where: { id: notificationId },
      });
      await tx.notificationItem.updateMany({
        data: { snapshot: update.snapshot },
        where: { notification_id: notificationId },
      });
    });
  }

  async updateDeliveries(updates: DeliveryWrite[]): Promise<void> {
    if (updates.length === 0) {
      return;
    }

    await this.db.client.$transaction(async (tx) => {
      for (const { id, ...data } of updates) {
        await tx.notificationDelivery.update({ data, where: { id } });
      }
    });
  }
}
