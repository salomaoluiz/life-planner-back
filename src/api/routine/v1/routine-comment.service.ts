import { Injectable } from '@nestjs/common';

import { CommentApiType, CommentThreadApiType } from '@api/routine/v1/dto/routine-comment.dto';
import { toCommentOutput } from '@api/routine/v1/routine-comment-output';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { FamilyMemberStatus } from '@family/domain/enum';
import { FindNotificationUsersUseCase } from '@notification/application/use-case/FindNotificationUsersUseCase';
import { FoldCommentNoticeUseCase } from '@notification/application/use-case/FoldCommentNoticeUseCase';
import { RemoveCommentFromNoticesUseCase } from '@notification/application/use-case/RemoveCommentFromNoticesUseCase';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { RoutineSwapNoticeCopy } from '@notification/domain/service/RoutineSwapNoticeCopy';
import { CountRoutineCommentsUseCase } from '@routine/application/use-case/CountRoutineCommentsUseCase';
import { CreateOccurrenceCommentUseCase } from '@routine/application/use-case/CreateOccurrenceCommentUseCase';
import { DeleteOccurrenceCommentUseCase } from '@routine/application/use-case/DeleteOccurrenceCommentUseCase';
import { GetOccurrenceCommentCountsUseCase } from '@routine/application/use-case/GetOccurrenceCommentCountsUseCase';
import { GetOccurrenceCommentsUseCase } from '@routine/application/use-case/GetOccurrenceCommentsUseCase';
import { MarkOccurrenceCommentsReadUseCase } from '@routine/application/use-case/MarkOccurrenceCommentsReadUseCase';
import { UpdateOccurrenceCommentUseCase } from '@routine/application/use-case/UpdateOccurrenceCommentUseCase';
import {
  OccurrenceCommentCount,
  RoutineCommentTotals,
  RoutineOccurrenceCommentEntity,
} from '@routine/domain/entity/RoutineOccurrenceCommentEntity';
import { RoutineMarkStatus, RoutineTimeKind } from '@routine/domain/enum';
import { CommentRecipients } from '@routine/domain/service/CommentRecipients';
import { CommentText } from '@routine/domain/service/CommentText';
import { clockIn, resolveTimeZone } from '@routine/domain/service/LocalDay';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

// Spec 190: the comments of an occurrence. The API only resolves who the caller is, the accepted members, the names and the push
// recipients; the rules live in the use cases. Every write runs in one transaction with the notices it creates.
@Injectable()
export class RoutineCommentService {
  constructor(
    private readonly context: RoutineContextService,
    private readonly db: Database,
    private readonly getFamilyMembersUseCase: GetFamilyMembersUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly findNotificationUsersUseCase: FindNotificationUsersUseCase,
    private readonly foldCommentNoticeUseCase: FoldCommentNoticeUseCase,
    private readonly removeCommentFromNoticesUseCase: RemoveCommentFromNoticesUseCase,
    private readonly getOccurrenceCommentsUseCase: GetOccurrenceCommentsUseCase,
    private readonly createOccurrenceCommentUseCase: CreateOccurrenceCommentUseCase,
    private readonly updateOccurrenceCommentUseCase: UpdateOccurrenceCommentUseCase,
    private readonly deleteOccurrenceCommentUseCase: DeleteOccurrenceCommentUseCase,
    private readonly markOccurrenceCommentsReadUseCase: MarkOccurrenceCommentsReadUseCase,
    private readonly getOccurrenceCommentCountsUseCase: GetOccurrenceCommentCountsUseCase,
    private readonly countRoutineCommentsUseCase: CountRoutineCommentsUseCase,
  ) {}

  async create(
    userId: string,
    taskId: string,
    dueDate: string,
    body: string,
  ): Promise<{ item: CommentApiType }> {
    const { accessibleOwners } = await this.context.access(userId);
    const { today } = await this.context.clock(userId);
    const now = new Date();

    return this.db.runInTransaction(async () => {
      const result = await this.createOccurrenceCommentUseCase.execute({
        accessibleOwners,
        body,
        dueDate,
        loadMemberIds: this.loadMemberIds(userId),
        loadNames: this.loadNames,
        taskId,
        today,
        userId,
      });

      await this.notify({
        acceptedMemberIds: result.acceptedMemberIds,
        actorId: userId,
        comment: result.item,
        mentions: result.item.mentions,
        now,
        occurrenceOwnerId: result.occurrenceOwnerId,
        routine: result.routine,
        taskName: result.task.name,
      });

      return { item: await this.output(result.item, userId) };
    });
  }

  // The comment of a mark (`PUT marks` with `comment`): the push goes in the transaction of the mark.
  async notifyMarkComment(input: {
    actorId: string;
    comment: RoutineOccurrenceCommentEntity;
    occurrenceOwnerId: null | string;
    routine: { owner: OwnerType; ownerId: string };
    taskName: string;
  }): Promise<void> {
    await this.notify({
      acceptedMemberIds:
        input.routine.owner === OwnerType.FAMILY
          ? await this.memberIds(input.actorId, input.routine.ownerId)
          : [],
      actorId: input.actorId,
      comment: input.comment,
      mentions: input.comment.mentions,
      now: new Date(),
      occurrenceOwnerId: input.occurrenceOwnerId,
      routine: input.routine,
      taskName: input.taskName,
    });
  }

  // ONE grouped statement for the occurrences a read shows (spec 190 FR 13).
  async markRead(
    userId: string,
    taskId: string,
    dueDate: string,
    lastReadAt: string,
  ): Promise<void> {
    const { accessibleOwners } = await this.context.access(userId);

    await this.markOccurrenceCommentsReadUseCase.execute({
      accessibleOwners,
      dueDate,
      lastReadAt: new Date(lastReadAt),
      taskId,
      userId,
    });
  }

  async occurrenceCounts(
    userId: string,
    entries: { dueDate: string; personal: boolean; taskId: string }[],
  ): Promise<Map<string, OccurrenceCommentCount>> {
    return this.getOccurrenceCommentCountsUseCase.execute({
      pairs: entries.map(({ dueDate, taskId }) => ({ dueDate, taskId })),
      personalTaskIds: entries.filter((entry) => entry.personal).map((entry) => entry.taskId),
      viewerId: userId,
    });
  }

  // A comment as the API shows it (names read once), for the answer of a write.
  async output(comment: RoutineOccurrenceCommentEntity, viewerId: string): Promise<CommentApiType> {
    const names = await this.userNames([
      ...(comment.authorId === null ? [] : [comment.authorId]),
      ...comment.mentions,
    ]);

    return toCommentOutput(comment, names, { canEdit: comment.authorId === viewerId });
  }

  async remove(userId: string, commentId: string): Promise<void> {
    const { accessibleOwners } = await this.context.access(userId);
    const now = new Date();

    await this.db.runInTransaction(async () => {
      await this.deleteOccurrenceCommentUseCase.execute({ accessibleOwners, commentId, userId });
      // A comment deleted before its push was delivered leaves the pending notice (spec 190 FR 20).
      await this.removeCommentFromNoticesUseCase.execute({ commentId, now });
    });
  }

  async routineTotals(routineIds: string[]): Promise<Map<string, RoutineCommentTotals>> {
    return this.countRoutineCommentsUseCase.execute({ routineIds });
  }

  async thread(userId: string, taskId: string, dueDate: string): Promise<CommentThreadApiType> {
    const { accessibleOwners } = await this.context.access(userId);
    const clock = await this.context.clock(userId);
    const data = await this.getOccurrenceCommentsUseCase.execute({
      accessibleOwners,
      dueDate,
      taskId,
      today: clock.today,
      userId,
    });
    const { mark, routine, task } = data;
    const family = routine.owner === OwnerType.FAMILY;
    const memberIds = family ? await this.memberIds(userId, routine.ownerId) : [];
    const names = await this.userNames([
      ...memberIds,
      ...data.items.flatMap((item) => [
        ...(item.authorId === null ? [] : [item.authorId]),
        ...item.mentions,
      ]),
      ...(mark?.doneById ? [mark.doneById] : []),
      ...(mark?.markedById ? [mark.markedById] : []),
      ...(data.occurrenceOwnerId ? [data.occurrenceOwnerId] : []),
    ]);
    function person(id: null | string): { id: string; name: string } | undefined {
      const name = id === null ? undefined : names.get(id);

      return id !== null && name !== undefined ? { id, name } : undefined;
    }
    const current = new Set(memberIds);
    const tokens = new Set(data.items.flatMap((item) => item.mentions));
    const former: Record<string, null | string> = {};

    for (const id of tokens) {
      if (!current.has(id)) {
        former[id] = names.get(id) ?? null;
      }
    }

    const doneBy = mark?.status === RoutineMarkStatus.DONE ? person(mark.doneById) : undefined;
    const markedBy = person(mark?.markedById ?? null);
    const time = task.time.kind === RoutineTimeKind.EXACT ? task.time.time : undefined;

    return {
      items: data.items.map((item) =>
        toCommentOutput(item, names, { canEdit: item.canEdit, unread: item.unread }),
      ),
      ...(family
        ? {
            members: memberIds.flatMap((id) => {
              const member = person(id);

              return member ? [member] : [];
            }),
          }
        : {}),
      ...(Object.keys(former).length > 0 ? { names: former } : {}),
      occurrence: {
        ...(doneBy ? { doneBy } : {}),
        dueDate,
        ...(mark ? { markedAt: mark.markedAt.toISOString() } : {}),
        ...(mark?.note
          ? {
              markNote: {
                at: mark.markedAt.toISOString(),
                ...(markedBy ? { by: markedBy } : {}),
                text: mark.note,
              },
            }
          : {}),
        ownerType: routine.owner,
        ...(data.occurrenceOwnerId ? { ownerUserId: data.occurrenceOwnerId } : {}),
        readOnly: data.readOnly,
        routineName: routine.name,
        state: occurrenceState({ clock, dueDate, mark, task }),
        taskId,
        taskName: task.name,
        ...(time ? { time } : {}),
      },
    };
  }

  async update(userId: string, commentId: string, body: string): Promise<{ item: CommentApiType }> {
    const { accessibleOwners } = await this.context.access(userId);
    const { today } = await this.context.clock(userId);
    const now = new Date();

    return this.db.runInTransaction(async () => {
      const result = await this.updateOccurrenceCommentUseCase.execute({
        accessibleOwners,
        body,
        commentId,
        loadMemberIds: this.loadMemberIds(userId),
        loadNames: this.loadNames,
        today,
        userId,
      });

      // Only the members the edit mentions for the first time hear about it (FR 8, 18); the owner was told by the first text.
      await this.notify({
        acceptedMemberIds: result.acceptedMemberIds,
        actorId: userId,
        comment: result.item,
        mentions: result.addedMentions,
        now,
        occurrenceOwnerId: null,
        routine: result.routine,
        taskName: result.task.name,
      });

      return { item: await this.output(result.item, userId) };
    });
  }

  // The names the comment use cases read (a deleted user answers null: "Ex-membro").
  loadNames = async (ids: string[]): Promise<Record<string, null | string>> => {
    const names = await this.userNames(ids);

    return Object.fromEntries(ids.map((id) => [id, names.get(id) ?? null]));
  };

  loadMemberIds(userId: string): (familyId: string) => Promise<string[]> {
    return async (familyId) => this.memberIds(userId, familyId);
  }

  // The accepted members of the family (the read itself answers 404 for a caller who is not one).
  private async memberIds(userId: string, familyId: string): Promise<string[]> {
    const members = await this.getFamilyMembersUseCase.execute({ familyId, userId });

    return members.flatMap((member) =>
      member.status === FamilyMemberStatus.JOINED && member.userId ? [member.userId] : [],
    );
  }

  // Spec 190 FR 17-19: the mentioned members plus the occurrence owner, minus the author, each with the text in their language.
  private async notify(input: {
    acceptedMemberIds: string[];
    actorId: string;
    comment: RoutineOccurrenceCommentEntity;
    mentions: string[];
    now: Date;
    occurrenceOwnerId: null | string;
    routine: { owner: OwnerType; ownerId: string };
    taskName: string;
  }): Promise<void> {
    const recipients = CommentRecipients.recipients({
      acceptedMemberIds: new Set(input.acceptedMemberIds),
      authorId: input.actorId,
      mentions: input.mentions,
      occurrenceOwnerId: input.occurrenceOwnerId,
      ownerType: input.routine.owner,
    });

    if (recipients.length === 0) {
      return;
    }

    const users = await this.findNotificationUsersUseCase.execute({
      userIds: recipients.map((recipient) => recipient.userId),
    });
    const byUser = new Map(users.map((user) => [user.preferences.userId, user]));
    const names = await this.userNames([input.actorId, ...input.comment.mentions]);
    const excerpt = CommentText.excerpt(
      CommentText.render(
        input.comment.body,
        Object.fromEntries(input.comment.mentions.map((id) => [id, names.get(id) ?? null])),
      ),
    );

    await this.foldCommentNoticeUseCase.execute({
      actorName: names.get(input.actorId) ?? '',
      comment: {
        dueDate: input.comment.dueDate,
        id: input.comment.id,
        taskId: input.comment.taskId,
      },
      excerpt,
      familyId: input.routine.ownerId,
      now: input.now,
      recipients: recipients.flatMap((recipient) => {
        const user = byUser.get(recipient.userId);

        return user
          ? [
              {
                disabled: user.disabledFamilyIds.has(input.routine.ownerId),
                mentioned: recipient.mentioned,
                preferences: user.preferences,
              },
            ]
          : [];
      }),
      taskName: input.taskName,
      whenLabel: (preferences: NotificationPreferences) =>
        RoutineSwapNoticeCopy.whenLabel(
          {
            dueDate: input.comment.dueDate,
            time: { kind: RoutineTimeKind.ANY },
            today: clockIn(resolveTimeZone(preferences.timeZone), input.now).today,
          },
          preferences.locale,
        ),
    });
  }

  private async userNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];

    if (unique.length === 0) {
      return new Map();
    }

    const users = await this.findUsersByIdsUseCase.execute({ ids: unique });

    return new Map(users.map((user) => [user.id, user.name]));
  }
}
