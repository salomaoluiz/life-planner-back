import {
  PointsLedgerApiType,
  PointsOverviewApiType,
  RedemptionApiType,
  RewardApiType,
} from '@api/routine/v1/dto/routine-points.dto';
import type { PointsOverviewOutput as PointsOverviewData } from '@routine/application/use-case/GetRoutinePointsUseCase';
import { RoutineRedemptionEntity } from '@routine/domain/entity/RoutineRedemptionEntity';
import { RoutineRewardEntity } from '@routine/domain/entity/RoutineRewardEntity';
import { LedgerPage } from '@routine/domain/repository';
import { orderPeople } from '@routine/domain/service/RoutinePeopleOrder';
import { pointsByWeight } from '@routine/domain/service/RoutinePoints';

// Spec 189 section 7: omitted fields are absent, never null.
export function toLedgerOutput(page: LedgerPage): PointsLedgerApiType {
  return {
    items: page.items.map((item) =>
      item.kind === 'EARNED'
        ? {
            ...(item.coveredUserName ? { coveredUserName: item.coveredUserName } : {}),
            date: item.date,
            kind: 'EARNED' as const,
            points: item.points,
            routineName: item.routineName ?? '',
            taskId: item.taskId ?? '',
            taskName: item.taskName ?? '',
            ...(item.weight === undefined ? {} : { weight: item.weight }),
          }
        : {
            date: item.date,
            kind: 'REDEMPTION' as const,
            points: item.points,
            ...(item.resolvedByName ? { resolvedByName: item.resolvedByName } : {}),
            rewardName: item.rewardName ?? '',
            status: item.status as NonNullable<typeof item.status>,
          },
    ),
    ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
    ...(page.summary ? { summary: page.summary } : {}),
  };
}
// The points a family shows when it is off: only the switch state, whether the family is read only and the table.
export function toOverviewOutput(
  data: PointsOverviewData,
  userId: string,
  names: ReadonlyMap<string, string>,
): PointsOverviewApiType {
  const base = {
    enabled: data.enabled,
    ...(data.enabledAt ? { enabledAt: data.enabledAt.toISOString() } : {}),
    familyId: data.familyId,
    pointsByWeight: pointsByWeight(),
    readOnly: data.readOnly,
  };

  if (!data.enabled) {
    return base;
  }

  return {
    ...base,
    ...(data.goal
      ? {
          goal: {
            earned: data.goal.earned,
            months: data.goal.months,
            points: data.goal.points,
            reached: data.goal.reached,
            reward: data.goal.reward,
            ...(data.goal.updatedById && names.get(data.goal.updatedById)
              ? { updatedByName: names.get(data.goal.updatedById) }
              : {}),
          },
        }
      : {}),
    // You first, then alphabetical (never by points).
    members: orderPeople(
      userId,
      data.members.map((member) => ({ ...member, name: names.get(member.userId) ?? '' })),
    ).map((member) => ({
      available: member.available,
      balance: member.balance,
      earnedThisMonth: member.earnedThisMonth,
      isMe: member.userId === userId,
      name: member.name,
      reserved: member.reserved,
      userId: member.userId,
    })),
    requests: data.requests.map((request) => ({
      canCancel: request.canCancel,
      canConfirm: request.canConfirm,
      createdAt: request.createdAt.toISOString(),
      id: request.id,
      ...(request.note ? { note: request.note } : {}),
      points: request.points,
      requestedBy: { id: request.requestedById ?? '', name: request.requestedByName },
      ...(request.rewardId ? { rewardId: request.rewardId } : {}),
      rewardName: request.rewardName,
    })),
    rewards: data.rewards.map(toRewardOutput),
    today: data.today,
  };
}
export function toRedemptionOutput(redemption: RoutineRedemptionEntity): RedemptionApiType {
  return {
    createdAt: redemption.createdAt.toISOString(),
    id: redemption.id,
    ...(redemption.note ? { note: redemption.note } : {}),
    points: redemption.points,
    ...(redemption.refuseReason ? { refuseReason: redemption.refuseReason } : {}),
    requestedBy: { id: redemption.requestedById ?? '', name: redemption.requestedByName },
    ...(redemption.resolution ? { resolution: redemption.resolution } : {}),
    ...(redemption.resolvedAt ? { resolvedAt: redemption.resolvedAt.toISOString() } : {}),
    ...(redemption.resolvedByName
      ? { resolvedBy: { id: redemption.resolvedById ?? '', name: redemption.resolvedByName } }
      : {}),
    ...(redemption.rewardId ? { rewardId: redemption.rewardId } : {}),
    rewardName: redemption.rewardName,
    status: redemption.status,
  };
}
export function toRewardOutput(reward: RoutineRewardEntity): RewardApiType {
  return {
    ...(reward.description ? { description: reward.description } : {}),
    id: reward.id,
    name: reward.name,
    points: reward.points,
  };
}
