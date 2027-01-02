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
import { NotificationModule } from '@notification/domain/enum';

export type INotificationRepository = {
  // Account deletion (section 4): every notice, device and preference of the user. Returns the notices deleted.
  deleteByUser(userId: string): Promise<number>;
  // Retention (FR 28): notices older than `noticeCutoff` (items and deliveries cascade), deliveries in a final state
  // older than `deliveryCutoff`.
  cleanup(
    noticeCutoff: Date,
    deliveryCutoff: Date,
  ): Promise<{ deliveries: number; notices: number }>;
  // One transaction: the notice, its items, one PENDING delivery per enabled device (not before `pushAt`) and, for a
  // summary, `last_summary_on` (FR 10, 27).
  create(notice: NewNotification, summaryDone: boolean): Promise<NotificationEntity>;
  // Spec 131 FR 3: ONE statement moving the Web Push deliveries still `SENT` to `DELIVERED`; `receivedAt` is clamped
  // between the delivery's creation and `now`. Returns how many were confirmed.
  confirmDeliveries(acks: DeliveryAck[], now: Date): Promise<number>;
  // Spec 190: the notice of the user for the occurrence that was created last (null without one).
  findLatestCommentNotice(
    userId: string,
    taskId: string,
    dueDate: string,
    now: Date,
  ): Promise<CommentNoticeRef | null>;
  // Spec 190: the notices still to be pushed that hold the comment (a deleted comment leaves them).
  findPendingCommentNotices(commentId: string, now: Date): Promise<CommentNoticeRef[]>;
  // Spec 190: rewrites the text and the snapshot of one comment notice (folding a comment, or removing one).
  updateCommentNotice(
    notificationId: string,
    update: { body: string; snapshot: NotificationSnapshot; title: string },
  ): Promise<void>;
  // Spec 190: a comment notice left without comments is deleted (items and deliveries cascade).
  deleteNotice(notificationId: string): Promise<void>;
  // Dedupe keys of every notice the user got on the local date (FR 14).
  findKeys(userId: string, localDate: string): Promise<Set<string>>;
  // Spec 157 FR 12: which of these dedupe keys the user already has in any notice (reminders never repeat).
  findExistingKeys(userId: string, keys: string[]): Promise<Set<string>>;
  // Newest first; one extra row tells whether there is a next page.
  findPage(query: NoticePageQuery): Promise<NoticePageEntry[]>;
  // Spec 131 FR 5: SENT Web Push deliveries with `resendCount < 3` and `next_attempt_at <= now` on enabled devices, with the
  // stop facts computed in SQL. Two queries: the candidates and the notice context of each.
  findDueResends(now: Date, limit: number): Promise<ResendCandidate[]>;
  findPendingDeliveries(now: Date, limit: number): Promise<PendingDelivery[]>;
  // Spec 177 FR 19: the PENDING deliveries of the notices that announce a swap request, with the request id of each.
  findPendingSwapRequestDeliveries(limit: number): Promise<PendingSwapRequestDelivery[]>;
  // SENT deliveries with a ticket between `newerThan` and `olderThan` (FR 27 step 4).
  findSentTickets(olderThan: Date, newerThan: Date, limit: number): Promise<SentTicket[]>;
  getUnreadStats(userId: string): Promise<UnreadStats>;
  markAllRead(userId: string, before: Date, now: Date): Promise<void>;
  // False when the notice is not the user's.
  markRead(userId: string, id: string, now: Date): Promise<boolean>;
  // Spec 131 FR 6: ONE statement for the whole batch; only rows still `SENT` move.
  applyResends(updates: ResendUpdate[], now: Date): Promise<void>;
  // Section 4: the items of one family leave the user's center (a notice left without items goes too).
  removeFamilyItems(userId: string, familyId: string): Promise<void>;
  // Section 4 / account deletion: everything of a family for every user.
  removeFamilyItemsForAll(familyId: string): Promise<void>;
  updateDeliveries(updates: DeliveryUpdate[]): Promise<void>;
};
export interface NoticePageQuery {
  cursor?: { createdAt: Date; id: string };
  limit: number;
  module?: NotificationModule;
  unread?: boolean;
  userId: string;
}
