import { Inject } from '@nestjs/common';

import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { INotificationRepository } from '@notification/domain/repository';
import { CommentPushGroup } from '@notification/domain/service/CommentPushGroup';
import { localMoment, pushNotBefore } from '@notification/domain/service/NotificationClock';
import { RoutineCommentNoticeCopy } from '@notification/domain/service/RoutineCommentNoticeCopy';
import { composeEvent } from '@notification/domain/service/SummaryComposer';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface FoldCommentNoticeInput {
  actorName: string;
  comment: { dueDate: string; id: string; taskId: string };
  excerpt: string;
  familyId: string;
  now: Date;
  recipients: {
    // The family switch of the recipient is off.
    disabled: boolean;
    mentioned: boolean;
    preferences: NotificationPreferences;
  }[];
  taskName: string;
  // The short date of the occurrence in the language and time zone of the recipient.
  whenLabel: (preferences: NotificationPreferences) => string;
}

// Spec 190 FR 17-20: the `ROUTINE_COMMENT` push of one comment, per recipient. The first comment of an occurrence is delivered right
// away; later ones inside the 5 minute window fold into ONE pending notice (`CommentPushGroup.plan`). Runs in the transaction of
// the comment. The 180 per-routine mute is never read: comments are addressed to the person. Returns the recipients notified.
export class FoldCommentNoticeUseCase implements UseCaseWithParams<FoldCommentNoticeInput, number> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
  ) {}

  async execute(input: FoldCommentNoticeInput): Promise<number> {
    const { comment, now } = input;
    let notified = 0;

    for (const recipient of input.recipients) {
      const { preferences } = recipient;

      if (recipient.disabled || preferences.disabledTypes.includes('ROUTINE_COMMENT')) {
        continue;
      }

      const latest = await this.notices.findLatestCommentNotice(
        preferences.userId,
        comment.taskId,
        comment.dueDate,
        now,
      );
      const plan = CommentPushGroup.plan({
        lastPushAt: latest?.pushAt ?? null,
        mentioned: recipient.mentioned,
        now,
        pendingGroup:
          latest?.pending === true
            ? { count: latest.count, mentioned: latest.mentioned, pushAt: latest.pushAt }
            : null,
        quietNotBefore: pushNotBefore(preferences, now),
      });
      const when = input.whenLabel(preferences);

      if (plan.action === 'FOLD' && latest) {
        const snapshot = {
          ...latest.snapshot,
          commentIds: [...latest.commentIds, comment.id],
          count: plan.count,
          mentioned: plan.mentioned,
        };
        const text = RoutineCommentNoticeCopy.fromItem(
          { snapshot } as unknown as NotificationItemInput,
          preferences.locale,
        );

        await this.notices.updateCommentNotice(latest.notificationId, {
          body: text.body,
          snapshot,
          title: text.title,
        });
        notified += 1;

        continue;
      }

      if (plan.action !== 'CREATE') {
        continue;
      }

      const item: NotificationItemInput = {
        dueDate: comment.dueDate,
        module: 'ROUTINE',
        owner: OwnerType.FAMILY,
        ownerId: input.familyId,
        route: `/routines/today?date=${comment.dueDate}&task=${comment.taskId}&comments=1`,
        snapshot: {
          actorName: input.actorName,
          commentIds: [comment.id],
          count: 1,
          description: input.taskName,
          excerpt: input.excerpt,
          locale: preferences.locale,
          mentioned: recipient.mentioned,
          taskName: input.taskName,
          when,
        },
        sourceId: comment.taskId,
        state: 'DUE_TODAY',
        type: 'ROUTINE_COMMENT',
        userIds: [preferences.userId],
      };
      const composed = composeEvent(item, preferences.locale);

      await this.notices.create(
        {
          body: composed.body,
          items: composed.items.map((line) => ({
            ...line,
            dedupeKey: CommentPushGroup.windowKey(
              comment.taskId,
              comment.dueDate,
              preferences.userId,
              plan.pushAt,
            ),
          })),
          kind: 'URGENT',
          localDate: localMoment(now, preferences.timeZone).date,
          pushAt: plan.pushAt,
          title: composed.title,
          userId: preferences.userId,
        },
        false,
      );
      notified += 1;
    }

    return notified;
  }
}
