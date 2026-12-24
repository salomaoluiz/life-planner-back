import { Injectable } from '@nestjs/common';

import { FindFamilyMemberUserIdsUseCase } from '@family/application/use-case/FindFamilyMemberUserIdsUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { NotificationType } from '@notification/domain/enum';
import { GetMissedStreaksUseCase } from '@routine/application/use-case/GetMissedStreaksUseCase';
import { GetRoutineMutesUseCase } from '@routine/application/use-case/GetRoutineMutesUseCase';
import { muteKey } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

export interface TurnAlertTarget {
  disabledTypes: readonly NotificationType[];
  // The owners the user is notified about (families turned off and archived already left out).
  owners: { owner: OwnerType; ownerId: string }[];
  userId: string;
}

// Spec 180 FR 15-16: the turn alert ("did not do the last 3 times"), run in the summary step. One `ROUTINE_ALERT` item per
// streak for EVERY accepted member of the family: the member of the streak gets the gentle copy (composed from the snapshot
// when the notice is created), the others name them. The dedupe key holds the start date of the streak, so a streak that only
// grows sends nothing again and a new one after a done sends again. Reads once per call: streaks, members, names, mutes.
@Injectable()
export class RoutineTurnAlertSource {
  constructor(
    private readonly findFamilyMemberUserIdsUseCase: FindFamilyMemberUserIdsUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly getMissedStreaksUseCase: GetMissedStreaksUseCase,
    private readonly getRoutineMutesUseCase: GetRoutineMutesUseCase,
  ) {}

  async alertsFor(input: {
    localDate: string;
    now: Date;
    targets: TurnAlertTarget[];
  }): Promise<Map<string, NotificationItemInput[]>> {
    const result = new Map<string, NotificationItemInput[]>();
    const targets = input.targets.filter(
      (target) => !target.disabledTypes.includes('ROUTINE_ALERT'),
    );
    const familyIds = [
      ...new Set(
        targets.flatMap((target) =>
          target.owners
            .filter((owner) => owner.owner === OwnerType.FAMILY)
            .map((owner) => owner.ownerId),
        ),
      ),
    ];

    if (familyIds.length === 0) {
      return result;
    }

    const memberIdsByFamily = await this.findFamilyMemberUserIdsUseCase.execute({ familyIds });
    const entries = await this.getMissedStreaksUseCase.execute({
      accessibleOwners: familyIds.map((ownerId) => ({ owner: OwnerType.FAMILY, ownerId })),
      clock: { minutes: 0, today: input.localDate },
      memberIdsByFamily,
      now: input.now,
    });

    if (entries.length === 0) {
      return result;
    }

    const mutes = await this.getRoutineMutesUseCase.execute({
      routineIds: entries.map((entry) => entry.routineId),
    });
    const names = new Map(
      (
        await this.findUsersByIdsUseCase.execute({
          ids: [...new Set(entries.map((entry) => entry.memberId))],
        })
      ).map((user) => [user.id, user.name]),
    );

    for (const target of targets) {
      const families = new Set(
        target.owners
          .filter((owner) => owner.owner === OwnerType.FAMILY)
          .map((owner) => owner.ownerId),
      );
      const items = entries
        .filter(
          (entry) =>
            families.has(entry.familyId) &&
            (memberIdsByFamily.get(entry.familyId) ?? []).includes(target.userId) &&
            !mutes.has(muteKey(entry.routineId, target.userId)),
        )
        .map(
          (entry): NotificationItemInput => ({
            dueDate: entry.streakStartDate,
            module: 'ROUTINE',
            owner: OwnerType.FAMILY,
            ownerId: entry.familyId,
            route: `/routines/overdue?person=${entry.memberId}`,
            snapshot: {
              count: entry.count,
              description: entry.taskName,
              memberId: entry.memberId,
              memberName: names.get(entry.memberId) ?? '',
              missedDates: entry.dueDates,
              mode: entry.mode,
              routineEvent: 'TURN',
              routineName: entry.routineName,
              taskId: entry.taskId,
              taskName: entry.taskName,
            },
            sourceId: `TURN:${entry.taskId}:${entry.memberId}`,
            state: 'OVERDUE',
            type: 'ROUTINE_ALERT',
            userIds: [target.userId],
          }),
        );

      if (items.length > 0) {
        result.set(target.userId, items);
      }
    }

    return result;
  }
}
