import {
  NotificationItem,
  NotificationSnapshot,
} from '@notification/domain/entity/NotificationItem';
import { NotificationKind } from '@notification/domain/enum';

export interface DeliveryAck {
  deliveryId: string;
  receivedAt: Date;
}
// Fix 5 (perf): the center page reads only what its response shows, not the whole item row.
export type NoticeListItem = Pick<
  NotificationItem,
  'dueDate' | 'route' | 'snapshot' | 'state' | 'type'
>;
export type NoticePageEntry = { itemCount: number; items: NoticeListItem[] } & Omit<
  NotificationEntity,
  'items'
>;
export interface NotificationEntity {
  body: string;
  createdAt: Date;
  id: string;
  items: NotificationItem[];
  kind: NotificationKind;
  localDate: string;
  readAt: Date | null;
  title: string;
  userId: string;
}
// A notice about to be written (FR 10, 14): the repository adds one PENDING delivery per enabled device.
export interface DeliveryUpdate {
  attempts?: number;
  error?: null | string;
  id: string;
  nextAttemptAt?: Date;
  resendCount?: number;
  sentAt?: Date;
  status: 'DELIVERED' | 'FAILED' | 'INVALID' | 'PENDING' | 'SENT';
  ticketId?: null | string;
}
export interface NewNotification {
  body: string;
  items: NotificationItem[];
  kind: NotificationKind;
  localDate: string;
  title: string;
  userId: string;
  // Urgent notices found during quiet hours wait for the end of the window (FR 16).
  pushAt: Date;
}
export interface PendingDelivery {
  attempts: number;
  body: string;
  deviceId: string;
  id: string;
  notificationId: string;
  provider: 'EXPO' | 'WEB_PUSH';
  route: string;
  title: string;
  token: string;
  webAuth: null | string;
  webP256dh: null | string;
}
// Spec 177: a push of a swap request that is still waiting to be sent.
export interface PendingSwapRequestDelivery {
  deliveryId: string;
  requestId: string;
}
export interface SentTicket {
  deliveryId: string;
  deviceId: string;
  ticketId: string;
}
export interface UnreadStats {
  count: number;
  lastCreatedAt: Date | null;
  lastReadAt: Date | null;
}
// Spec 131 FR 5: a Web Push delivery whose resend is due, with the facts that decide whether it is still sent.
export interface ResendCandidate {
  delivery: PendingDelivery;
  localDate: string;
  quietEndMinute: number;
  quietStartMinute: number;
  resendCount: number;
  stop: boolean;
  timeZone: string;
}
// Spec 131 FR 6: the new state of a delivery after its resend was decided or tried.
export interface ResendUpdate {
  id: string;
  nextAttemptAt: Date;
  resendCount: number;
  // True when the resend was accepted by the push service (`sent_at` moves to `now`).
  sent: boolean;
}

// Spec 190 FR 20: the latest `ROUTINE_COMMENT` notice of a recipient for one occurrence. `pushAt` is the window start (the
// instant its push is due, stored in the dedupe key); `pending` is a notice whose push has not been due yet.
export interface CommentNoticeRef {
  commentIds: string[];
  count: number;
  mentioned: boolean;
  notificationId: string;
  pending: boolean;
  pushAt: Date;
  snapshot: NotificationSnapshot;
  userId: string;
}
