import { Inject, Injectable } from '@nestjs/common';

import { Prisma } from '@db/client';
import { NotificationMapper } from '@notification/data/datasource/mapper/NotificationMapper';
import {
  CommentItemRow,
  INotificationDatasource,
} from '@notification/data/repository/datasource/INotificationDatasource';
import {
  CommentNoticeRef,
  DeliveryAck,
  DeliveryUpdate,
  NewNotification,
  NoticePageEntry,
  NotificationEntity,
  PendingDelivery,
  PendingSwapRequestDelivery,
  ResendCandidate,
  ResendUpdate,
  SentTicket,
  UnreadStats,
} from '@notification/domain/entity/NotificationEntity';
import { NotificationSnapshot } from '@notification/domain/entity/NotificationItem';
import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';
import { INotificationRepository, NoticePageQuery } from '@notification/domain/repository';

// `ROUTINE_COMMENT:<task>:<date>:<user>:<window start ISO>`: the window start is what follows the fourth colon.
function toCommentRef(row: CommentItemRow, now: Date): CommentNoticeRef {
  const snapshot = row.snapshot as unknown as NotificationSnapshot;
  const pushAt = new Date(row.dedupe_key.split(':').slice(4).join(':'));

  return {
    commentIds: snapshot.commentIds ?? [],
    count: snapshot.count ?? 1,
    mentioned: snapshot.mentioned ?? false,
    notificationId: row.notification_id,
    pending: pushAt.getTime() > now.getTime(),
    pushAt,
    snapshot,
    userId: row.user_id,
  };
}

@Injectable()
export class NotificationRepository implements INotificationRepository {
  constructor(
    @Inject('INotificationDatasource') private readonly datasource: INotificationDatasource,
  ) {}

  async applyResends(updates: ResendUpdate[], now: Date): Promise<void> {
    await this.datasource.applyResends(
      updates.map((update) => update.id),
      updates.map((update) => update.resendCount),
      updates.map((update) => update.nextAttemptAt),
      updates.map((update) => update.sent),
      now,
    );
  }

  async cleanup(
    noticeCutoff: Date,
    deliveryCutoff: Date,
  ): Promise<{ deliveries: number; notices: number }> {
    return this.datasource.cleanup(noticeCutoff, deliveryCutoff);
  }

  async confirmDeliveries(acks: DeliveryAck[], now: Date): Promise<number> {
    return this.datasource.confirmDeliveries(
      acks.map((ack) => ack.deliveryId),
      acks.map((ack) => ack.receivedAt),
      now,
    );
  }

  async create(notice: NewNotification, summaryDone: boolean): Promise<NotificationEntity> {
    const row = await this.datasource.create({
      body: notice.body,
      items: notice.items.map((item) => ({
        dedupe_key: item.dedupeKey,
        due_date: new Date(`${item.dueDate}T00:00:00.000Z`),
        module: item.module,
        owner: item.owner,
        owner_id: item.ownerId,
        position: item.position,
        route: item.route,
        snapshot: item.snapshot as unknown as Prisma.InputJsonValue,
        source_id: item.sourceId,
        state: item.state,
        type: item.type,
      })),
      kind: notice.kind,
      local_date: notice.localDate,
      push_at: notice.pushAt,
      summary_done: summaryDone,
      title: notice.title,
      user_id: notice.userId,
    });

    return NotificationMapper.toNotification(row);
  }

  async deleteNotice(notificationId: string): Promise<void> {
    await this.datasource.deleteNotice(notificationId);
  }

  async deleteByUser(userId: string): Promise<number> {
    return this.datasource.deleteByUser(userId);
  }

  async findDueResends(now: Date, limit: number): Promise<ResendCandidate[]> {
    const rows = await this.datasource.findDueResends(now, limit);

    if (rows.length === 0) {
      return [];
    }

    const contexts = new Map(
      (await this.datasource.findDeliveriesByIds(rows.map((row) => row.id))).map((context) => [
        context.id,
        context,
      ]),
    );
    const defaults = defaultPreferences('');

    return rows.flatMap((row) => {
      const context = contexts.get(row.id);

      // The delivery or its device went away between the two reads.
      if (!context) {
        return [];
      }

      return [
        {
          delivery: NotificationMapper.toPendingDelivery(context),
          localDate: row.local_date,
          quietEndMinute: row.quiet_end_minute ?? defaults.quietEndMinute,
          quietStartMinute: row.quiet_start_minute ?? defaults.quietStartMinute,
          resendCount: row.resend_count,
          stop: row.stop,
          timeZone: row.time_zone ?? defaults.timeZone,
        },
      ];
    });
  }

  async findExistingKeys(userId: string, keys: string[]): Promise<Set<string>> {
    return new Set(await this.datasource.findExistingKeys(userId, keys));
  }

  async findKeys(userId: string, localDate: string): Promise<Set<string>> {
    return new Set(await this.datasource.findKeys(userId, localDate));
  }

  async findPage(query: NoticePageQuery): Promise<NoticePageEntry[]> {
    const rows = await this.datasource.findPage(query);

    return rows.map((row) => NotificationMapper.toNoticePageEntry(row));
  }

  async findLatestCommentNotice(
    userId: string,
    taskId: string,
    dueDate: string,
    now: Date,
  ): Promise<CommentNoticeRef | null> {
    const row = await this.datasource.findLatestCommentItem(
      userId,
      `ROUTINE_COMMENT:${taskId}:${dueDate}:${userId}:`,
    );

    return row ? toCommentRef(row, now) : null;
  }

  async findPendingCommentNotices(commentId: string, now: Date): Promise<CommentNoticeRef[]> {
    const rows = await this.datasource.findCommentItemsByComment(commentId);

    return rows.map((row) => toCommentRef(row, now)).filter((ref) => ref.pending);
  }

  async findPendingDeliveries(now: Date, limit: number): Promise<PendingDelivery[]> {
    const rows = await this.datasource.findPendingDeliveries(now, limit);

    return rows.map((row) => NotificationMapper.toPendingDelivery(row));
  }

  async findPendingSwapRequestDeliveries(limit: number): Promise<PendingSwapRequestDelivery[]> {
    const rows = await this.datasource.findPendingSwapRequestDeliveries(limit);

    return rows.flatMap((row) => {
      const requestId = (row.notification.items[0]?.snapshot as { requestId?: string } | undefined)
        ?.requestId;

      return requestId ? [{ deliveryId: row.id, requestId }] : [];
    });
  }

  async findSentTickets(olderThan: Date, newerThan: Date, limit: number): Promise<SentTicket[]> {
    const rows = await this.datasource.findSentTickets(olderThan, newerThan, limit);

    return rows.map((row) => ({
      deliveryId: row.id,
      deviceId: row.device_id,
      ticketId: row.ticket_id as string,
    }));
  }

  async getUnreadStats(userId: string): Promise<UnreadStats> {
    const stats = await this.datasource.getUnreadStats(userId);

    return {
      count: stats.count,
      lastCreatedAt: stats.last_created_at,
      lastReadAt: stats.last_read_at,
    };
  }

  async markAllRead(userId: string, before: Date, now: Date): Promise<void> {
    await this.datasource.markAllRead(userId, before, now);
  }

  async markRead(userId: string, id: string, now: Date): Promise<boolean> {
    return (await this.datasource.markRead(userId, id, now)) > 0;
  }

  async removeFamilyItems(userId: string, familyId: string): Promise<void> {
    await this.datasource.removeFamilyItems(userId, familyId);
  }

  async removeFamilyItemsForAll(familyId: string): Promise<void> {
    await this.datasource.removeFamilyItems(undefined, familyId);
  }

  async updateCommentNotice(
    notificationId: string,
    update: { body: string; snapshot: NotificationSnapshot; title: string },
  ): Promise<void> {
    await this.datasource.updateCommentNotice(notificationId, {
      body: update.body,
      snapshot: update.snapshot as unknown as Prisma.InputJsonValue,
      title: update.title,
    });
  }

  async updateDeliveries(updates: DeliveryUpdate[]): Promise<void> {
    await this.datasource.updateDeliveries(
      updates.map((update) => ({
        attempts: update.attempts,
        error: update.error,
        id: update.id,
        next_attempt_at: update.nextAttemptAt,
        resend_count: update.resendCount,
        sent_at: update.sentAt,
        status: update.status,
        ticket_id: update.ticketId,
      })),
    );
  }
}
