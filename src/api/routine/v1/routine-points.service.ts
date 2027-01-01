import { Injectable } from '@nestjs/common';

import {
  PointsGoalApiType,
  PointsLedgerApiType,
  PointsOverviewApiType,
  RedemptionApiType,
  RewardApiType,
} from '@api/routine/v1/dto/routine-points.dto';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import {
  toLedgerOutput,
  toOverviewOutput,
  toRedemptionOutput,
  toRewardOutput,
} from '@api/routine/v1/routine-points-output';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { FamilyMemberStatus } from '@family/domain/enum';
import { CreateEventNoticesUseCase } from '@notification/application/use-case/CreateEventNoticesUseCase';
import { FindNotificationUsersUseCase } from '@notification/application/use-case/FindNotificationUsersUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationPreferences } from '@notification/domain/entity/NotificationPreferences';
import { ArchiveRoutineRewardUseCase } from '@routine/application/use-case/ArchiveRoutineRewardUseCase';
import { CancelRedemptionUseCase } from '@routine/application/use-case/CancelRedemptionUseCase';
import { ClearRoutinePointsGoalUseCase } from '@routine/application/use-case/ClearRoutinePointsGoalUseCase';
import { ConfirmRedemptionUseCase } from '@routine/application/use-case/ConfirmRedemptionUseCase';
import { CreateRoutineRewardUseCase } from '@routine/application/use-case/CreateRoutineRewardUseCase';
import { GetRoutinePointsLedgerUseCase } from '@routine/application/use-case/GetRoutinePointsLedgerUseCase';
import { GetRoutinePointsUseCase } from '@routine/application/use-case/GetRoutinePointsUseCase';
import { RefuseRedemptionUseCase } from '@routine/application/use-case/RefuseRedemptionUseCase';
import { RequestRedemptionUseCase } from '@routine/application/use-case/RequestRedemptionUseCase';
import { SetRoutinePointsEnabledUseCase } from '@routine/application/use-case/SetRoutinePointsEnabledUseCase';
import { SetRoutinePointsGoalUseCase } from '@routine/application/use-case/SetRoutinePointsGoalUseCase';
import { UpdateRoutineRewardUseCase } from '@routine/application/use-case/UpdateRoutineRewardUseCase';
import { GoalReached } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

type PointsEvent = 'CONFIRMED' | 'GOAL_REACHED' | 'REFUSED' | 'REQUEST';
interface PointsNotice {
  actorName: string;
  dueDate: string;
  event: PointsEvent;
  familyId: string;
  goalMonth?: string;
  points: number;
  reason?: string;
  recipientId: string;
  rewardName: string;
  route: string;
  sourceId: string;
}

// Spec 189: the points section. The API only resolves who the caller is, the accepted members of the family, their names and the
// notice recipients; the rules live in the use cases. Every write runs in one transaction with the notices it creates.
@Injectable()
export class RoutinePointsService {
  constructor(
    private readonly context: RoutineContextService,
    private readonly db: Database,
    private readonly getFamilyMembersUseCase: GetFamilyMembersUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly findNotificationUsersUseCase: FindNotificationUsersUseCase,
    private readonly createEventNoticesUseCase: CreateEventNoticesUseCase,
    private readonly getRoutinePointsUseCase: GetRoutinePointsUseCase,
    private readonly getRoutinePointsLedgerUseCase: GetRoutinePointsLedgerUseCase,
    private readonly setRoutinePointsEnabledUseCase: SetRoutinePointsEnabledUseCase,
    private readonly setRoutinePointsGoalUseCase: SetRoutinePointsGoalUseCase,
    private readonly clearRoutinePointsGoalUseCase: ClearRoutinePointsGoalUseCase,
    private readonly createRoutineRewardUseCase: CreateRoutineRewardUseCase,
    private readonly updateRoutineRewardUseCase: UpdateRoutineRewardUseCase,
    private readonly archiveRoutineRewardUseCase: ArchiveRoutineRewardUseCase,
    private readonly requestRedemptionUseCase: RequestRedemptionUseCase,
    private readonly confirmRedemptionUseCase: ConfirmRedemptionUseCase,
    private readonly refuseRedemptionUseCase: RefuseRedemptionUseCase,
    private readonly cancelRedemptionUseCase: CancelRedemptionUseCase,
  ) {}

  async archiveReward(userId: string, id: string): Promise<void> {
    const { accessibleOwners } = await this.context.access(userId);

    await this.db.runInTransaction(async () =>
      this.archiveRoutineRewardUseCase.execute({ accessibleOwners, id, userId }),
    );
  }

  async cancel(userId: string, id: string): Promise<{ item: RedemptionApiType }> {
    const { accessibleOwners } = await this.context.access(userId);

    return this.db.runInTransaction(async () => ({
      item: toRedemptionOutput(
        await this.cancelRedemptionUseCase.execute({ accessibleOwners, id, userId }),
      ),
    }));
  }

  async clearGoal(userId: string, familyId: string): Promise<void> {
    const { accessibleOwners } = await this.context.access(userId);

    await this.db.runInTransaction(async () =>
      this.clearRoutinePointsGoalUseCase.execute({ accessibleOwners, familyId, userId }),
    );
  }

  async confirm(userId: string, id: string): Promise<{ item: RedemptionApiType }> {
    return this.answer(userId, id, 'CONFIRMED');
  }

  async createReward(
    userId: string,
    body: { description?: string; familyId: string; name: string; points: number },
  ): Promise<{ item: RewardApiType }> {
    const { accessibleOwners } = await this.context.access(userId);

    return this.db.runInTransaction(async () => ({
      item: toRewardOutput(
        await this.createRoutineRewardUseCase.execute({ ...body, accessibleOwners, userId }),
      ),
    }));
  }

  async ledger(
    userId: string,
    query: { cursor?: string; familyId: string; month?: string },
  ): Promise<PointsLedgerApiType> {
    const { accessibleOwners } = await this.context.access(userId);
    const { today } = await this.context.clock(userId);

    return toLedgerOutput(
      await this.getRoutinePointsLedgerUseCase.execute({
        ...query,
        accessibleOwners,
        today,
        userId,
      }),
    );
  }

  // Spec 189 FR 19: the push of a goal reached, to every accepted member, once per family and month (the mark write that crossed
  // it, or the goal write, is the only caller). Created in the transaction of that write.
  async notifyGoalReached(actorId: string, goal: GoalReached, now: Date): Promise<void> {
    const members = await this.memberIds(actorId, goal.familyId);

    await this.notify(
      members.map((recipientId) => ({
        actorName: '',
        dueDate: `${goal.month}-01`,
        event: 'GOAL_REACHED' as const,
        familyId: goal.familyId,
        goalMonth: goal.month,
        points: goal.goalPoints,
        recipientId,
        rewardName: goal.reward,
        route: `/routines/points?family=${goal.familyId}`,
        sourceId: `GOAL:${goal.familyId}`,
      })),
      now,
    );
  }

  async overview(userId: string, familyId: string): Promise<PointsOverviewApiType> {
    const { accessibleOwners } = await this.context.access(userId);
    const { today } = await this.context.clock(userId);
    // A family the caller is not an accepted member of answers 404 here.
    const memberIds = await this.memberIds(userId, familyId);
    const data = await this.getRoutinePointsUseCase.execute({
      accessibleOwners,
      familyId,
      memberIds,
      today,
      userId,
    });
    const names = await this.userNames([
      ...memberIds,
      ...(data.goal?.updatedById ? [data.goal.updatedById] : []),
    ]);

    return toOverviewOutput(data, userId, names);
  }

  async refuse(
    userId: string,
    id: string,
    body: { reason?: null | string },
  ): Promise<{ item: RedemptionApiType }> {
    return this.answer(userId, id, 'REFUSED', body.reason);
  }

  async request(
    userId: string,
    rewardId: string,
    body: { note?: null | string },
  ): Promise<{ available: number; item: RedemptionApiType }> {
    const { accessibleOwners } = await this.context.access(userId);
    const requesterName = await this.userName(userId);
    const now = new Date();

    return this.db.runInTransaction(async () => {
      const result = await this.requestRedemptionUseCase.execute({
        accessibleOwners,
        note: body.note,
        requesterName,
        rewardId,
        userId,
      });
      // A family of one member has nobody to ask: no push (the requester can still cancel).
      const others = (await this.memberIds(userId, result.item.familyId)).filter(
        (memberId) => memberId !== userId,
      );

      await this.notify(
        others.map((recipientId) => ({
          actorName: requesterName,
          dueDate: now.toISOString().slice(0, 10),
          event: 'REQUEST' as const,
          familyId: result.item.familyId,
          points: result.item.points,
          recipientId,
          rewardName: result.item.rewardName,
          route: `/routines/points?family=${result.item.familyId}&request=${result.item.id}`,
          sourceId: `${result.item.id}:REQUEST`,
        })),
        now,
      );

      return { available: result.available, item: toRedemptionOutput(result.item) };
    });
  }

  async setEnabled(
    userId: string,
    body: { enabled: boolean; familyId: string },
  ): Promise<PointsOverviewApiType> {
    const { accessibleOwners } = await this.context.access(userId);

    await this.db.runInTransaction(async () =>
      this.setRoutinePointsEnabledUseCase.execute({ ...body, accessibleOwners, userId }),
    );

    return this.overview(userId, body.familyId);
  }

  async setGoal(
    userId: string,
    body: { familyId: string; points: number; reward: string },
  ): Promise<{ goal?: PointsGoalApiType }> {
    const { accessibleOwners } = await this.context.access(userId);
    const { today } = await this.context.clock(userId);
    const now = new Date();

    await this.db.runInTransaction(async () => {
      const result = await this.setRoutinePointsGoalUseCase.execute({
        ...body,
        accessibleOwners,
        now,
        today,
        userId,
      });

      if (result.goalReached) {
        await this.notifyGoalReached(userId, result.goalReached, now);
      }
    });

    return { goal: (await this.overview(userId, body.familyId)).goal };
  }

  async updateReward(
    userId: string,
    id: string,
    body: { description?: null | string; name?: string; points?: number },
  ): Promise<{ item: RewardApiType }> {
    const { accessibleOwners } = await this.context.access(userId);

    return this.db.runInTransaction(async () => ({
      item: toRewardOutput(
        await this.updateRoutineRewardUseCase.execute({ ...body, accessibleOwners, id, userId }),
      ),
    }));
  }

  // Confirm or refuse: another member answers and the requester hears about it, in the transaction of the write.
  private async answer(
    userId: string,
    id: string,
    kind: 'CONFIRMED' | 'REFUSED',
    reason?: null | string,
  ): Promise<{ item: RedemptionApiType }> {
    const { accessibleOwners } = await this.context.access(userId);
    const resolverName = await this.userName(userId);
    const now = new Date();

    return this.db.runInTransaction(async () => {
      const useCase =
        kind === 'CONFIRMED' ? this.confirmRedemptionUseCase : this.refuseRedemptionUseCase;
      const item = await useCase.execute({
        accessibleOwners,
        id,
        now,
        reason,
        resolverName,
        userId,
      });

      if (item.requestedById !== null) {
        await this.notify(
          [
            {
              actorName: resolverName,
              dueDate: now.toISOString().slice(0, 10),
              event: kind,
              familyId: item.familyId,
              points: item.points,
              ...(item.refuseReason ? { reason: item.refuseReason } : {}),
              recipientId: item.requestedById,
              rewardName: item.rewardName,
              route: `/routines/points/ledger?family=${item.familyId}`,
              sourceId: `${item.id}:${kind}`,
            },
          ],
          now,
        );
      }

      return { item: toRedemptionOutput(item) };
    });
  }

  // The accepted members of the family (the read itself answers 404 for a caller who is not one).
  private async memberIds(userId: string, familyId: string): Promise<string[]> {
    const members = await this.getFamilyMembersUseCase.execute({ familyId, userId });

    return members.flatMap((member) =>
      member.status === FamilyMemberStatus.JOINED && member.userId ? [member.userId] : [],
    );
  }

  // Spec 189 FR 25: one URGENT notice per recipient who left `ROUTINE_POINTS` and the family on; quiet hours delay only the push.
  private async notify(events: PointsNotice[], now: Date): Promise<void> {
    if (events.length === 0) {
      return;
    }

    const recipients = await this.findNotificationUsersUseCase.execute({
      userIds: [...new Set(events.map((event) => event.recipientId))],
    });
    const byUser = new Map(recipients.map((user) => [user.preferences.userId, user]));
    const items: { item: NotificationItemInput; preferences: NotificationPreferences }[] = [];

    for (const event of events) {
      const user = byUser.get(event.recipientId);

      // The same rule as the swap notices: the type left on and the family not turned off.
      if (
        !user ||
        user.preferences.disabledTypes.includes('ROUTINE_POINTS') ||
        user.disabledFamilyIds.has(event.familyId)
      ) {
        continue;
      }

      items.push({
        item: {
          dueDate: event.dueDate,
          module: 'ROUTINE',
          owner: OwnerType.FAMILY,
          ownerId: event.familyId,
          route: event.route,
          snapshot: {
            actorName: event.actorName,
            description: event.rewardName,
            ...(event.goalMonth ? { goalMonth: event.goalMonth } : {}),
            pointsEvent: event.event,
            pointsValue: event.points,
            ...(event.reason ? { refuseReason: event.reason } : {}),
            rewardName: event.rewardName,
          },
          sourceId: event.sourceId,
          state: 'DUE_TODAY',
          type: 'ROUTINE_POINTS',
          userIds: [event.recipientId],
        },
        preferences: user.preferences,
      });
    }

    await this.createEventNoticesUseCase.execute({ events: items, now });
  }

  private async userName(id: string): Promise<string> {
    return (await this.userNames([id])).get(id) ?? '';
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
