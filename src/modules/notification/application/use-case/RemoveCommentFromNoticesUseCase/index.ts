import { Inject } from '@nestjs/common';

import { NotificationSnapshot } from '@notification/domain/entity/NotificationItem';
import { INotificationRepository } from '@notification/domain/repository';
import { RoutineCommentNoticeCopy } from '@notification/domain/service/RoutineCommentNoticeCopy';
import { UseCaseWithParams } from '@shared/application/use-case/types';

export interface RemoveCommentFromNoticesInput {
  commentId: string;
  now: Date;
}

// Spec 190 FR 20: a comment deleted before its notice was pushed leaves the notice: the text is recomposed for the comments left
// and a notice without comments is deleted. A notice already pushed is never touched. Returns the notices changed or deleted.
export class RemoveCommentFromNoticesUseCase implements UseCaseWithParams<
  RemoveCommentFromNoticesInput,
  number
> {
  constructor(
    @Inject('INotificationRepository') private readonly notices: INotificationRepository,
  ) {}

  async execute(input: RemoveCommentFromNoticesInput): Promise<number> {
    const pending = await this.notices.findPendingCommentNotices(input.commentId, input.now);

    for (const notice of pending) {
      const commentIds = notice.commentIds.filter((id) => id !== input.commentId);

      if (commentIds.length === 0) {
        await this.notices.deleteNotice(notice.notificationId);

        continue;
      }

      const snapshot: NotificationSnapshot = {
        ...notice.snapshot,
        commentIds,
        count: commentIds.length,
      };
      const text = RoutineCommentNoticeCopy.fromItem(
        { snapshot } as unknown as Parameters<typeof RoutineCommentNoticeCopy.fromItem>[0],
        snapshot.locale ?? 'pt-BR',
      );

      await this.notices.updateCommentNotice(notice.notificationId, {
        body: text.body,
        snapshot,
        title: text.title,
      });
    }

    return pending.length;
  }
}
