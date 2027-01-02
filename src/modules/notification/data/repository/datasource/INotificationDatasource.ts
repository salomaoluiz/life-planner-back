import {
  Notification,
  NotificationDelivery,
  NotificationDevice,
  NotificationItem,
  Prisma,
} from '@db/client';

export type DeliveryWithContext = {
  device: NotificationDevice;
  notification: { items: NotificationItem[] } & Notification;
} & NotificationDelivery;
export interface DeliveryWrite {
  attempts?: number;
  error?: null | string;
  id: string;
  next_attempt_at?: Date;
  resend_count?: number;
  sent_at?: Date;
  status: NotificationDelivery['status'];
  ticket_id?: null | string;
}
export interface INotificationDatasource {
  applyResends(
    ids: string[],
    resendCounts: number[],
    nextAttemptAts: Date[],
    sents: boolean[],
    now: Date,
  ): Promise<void>;
  cleanup(
    noticeCutoff: Date,
    deliveryCutoff: Date,
  ): Promise<{ deliveries: number; notices: number }>;
  confirmDeliveries(ids: string[], receivedAt: Date[], now: Date): Promise<number>;
  create(write: NoticeWrite): Promise<NotificationWithItems>;
  deleteByUser(userId: string): Promise<number>;
  deleteNotice(notificationId: string): Promise<void>;
  findCommentItemsByComment(commentId: string): Promise<CommentItemRow[]>;
  findDeliveriesByIds(ids: string[]): Promise<DeliveryWithContext[]>;
  findDueResends(now: Date, limit: number): Promise<ResendRow[]>;
  findExistingKeys(userId: string, keys: string[]): Promise<string[]>;
  findKeys(userId: string, localDate: string): Promise<string[]>;
  findPage(query: {
    cursor?: { createdAt: Date; id: string };
    limit: number;
    module?: NotificationItem['module'];
    unread?: boolean;
    userId: string;
  }): Promise<NoticePageRow[]>;
  findLatestCommentItem(userId: string, keyPrefix: string): Promise<CommentItemRow | null>;
  findPendingDeliveries(now: Date, limit: number): Promise<DeliveryWithContext[]>;
  findPendingSwapRequestDeliveries(limit: number): Promise<SwapRequestDeliveryRow[]>;
  findSentTickets(olderThan: Date, newerThan: Date, limit: number): Promise<NotificationDelivery[]>;
  getUnreadStats(
    userId: string,
  ): Promise<{ count: number; last_created_at: Date | null; last_read_at: Date | null }>;
  markAllRead(userId: string, before: Date, now: Date): Promise<void>;
  markRead(userId: string, id: string, now: Date): Promise<number>;
  removeFamilyItems(userId: string | undefined, familyId: string): Promise<void>;
  updateCommentNotice(
    notificationId: string,
    update: { body: string; snapshot: Prisma.InputJsonValue; title: string },
  ): Promise<void>;
  updateDeliveries(updates: DeliveryWrite[]): Promise<void>;
}
// Spec 190: the item of a `ROUTINE_COMMENT` notice (one item per notice).
export type CommentItemRow = Pick<
  NotificationItem,
  'dedupe_key' | 'notification_id' | 'snapshot' | 'user_id'
>;
export interface NoticeItemWrite {
  dedupe_key: string;
  due_date: Date;
  module: NotificationItem['module'];
  owner: NotificationItem['owner'];
  owner_id: string;
  position: number;
  route: string;
  snapshot: Prisma.InputJsonValue;
  source_id: string;
  state: NotificationItem['state'];
  type: NotificationItem['type'];
}
export type NoticePageRow = {
  _count: { items: number };
  items: Pick<NotificationItem, 'due_date' | 'route' | 'snapshot' | 'state' | 'type'>[];
} & Notification;
export interface NoticeWrite {
  body: string;
  items: NoticeItemWrite[];
  kind: Notification['kind'];
  local_date: string;
  push_at: Date;
  summary_done: boolean;
  title: string;
  user_id: string;
}
export type NotificationWithItems = { items: NotificationItem[] } & Notification;
export interface ResendRow {
  id: string;
  local_date: string;
  quiet_end_minute: null | number;
  quiet_start_minute: null | number;
  resend_count: number;
  stop: boolean;
  time_zone: null | string;
}

// Spec 177: the id of a PENDING delivery with the snapshot of the item that announces a swap request.
export interface SwapRequestDeliveryRow {
  id: string;
  notification: { items: { snapshot: unknown }[] };
}
