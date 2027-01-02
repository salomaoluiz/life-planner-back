import { Injectable } from '@nestjs/common';

import { CollectRequest, INoticeCollector } from '@api/notification/v1/collectors/types';
import { FindFamilyMemberUserIdsUseCase } from '@family/application/use-case/FindFamilyMemberUserIdsUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { dayLineText, habitLabel } from '@notification/domain/service/RoutineNoticeCopy';
import { GetRoutineDaySummaryForUsersUseCase } from '@routine/application/use-case/GetRoutineDaySummaryForUsersUseCase';
import { DayLines, LineName } from '@routine/domain/service/RoutineDayLines';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const DEFAULT_LOCALE = 'pt-BR';
const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

function labelOf(name: LineName): string {
  return name.time ? `${name.name} ${name.time}` : name.name;
}

// Spec 180 FR 11-13: the routine lines of the daily summary, per user: `ROUTINE_DAY` items `TODAY` (the user's tasks of the day)
// and `OVERDUE`, owned by the user (owner USER) and addressed to them only. Summary mode only; ONE batched read per group of
// users with the same local date. Texts the center shows come from the snapshot (labels, counts) in the app language.
@Injectable()
export class RoutineNoticeCollector implements INoticeCollector {
  constructor(
    private readonly findFamilyMemberUserIdsUseCase: FindFamilyMemberUserIdsUseCase,
    private readonly getRoutineDaySummaryForUsersUseCase: GetRoutineDaySummaryForUsersUseCase,
  ) {}

  async collect(request: CollectRequest): Promise<NotificationItemInput[]> {
    const { ownersByUser = {}, userIds = [] } = request;

    if (request.mode !== 'summary' || userIds.length === 0) {
      return [];
    }

    const targets = userIds.filter((userId) => (ownersByUser[userId] ?? []).length > 0);

    if (targets.length === 0) {
      return [];
    }

    const familyIds = [
      ...new Set(
        targets.flatMap((userId) =>
          ownersByUser[userId]
            .filter((owner) => owner.owner === OwnerType.FAMILY)
            .map((owner) => owner.ownerId),
        ),
      ),
    ];
    const members = await this.findFamilyMemberUserIdsUseCase.execute({ familyIds });
    const lines = await this.getRoutineDaySummaryForUsersUseCase.execute({
      now: request.now ?? new Date(),
      users: targets.map((userId) => ({
        accessibleOwners: ownersByUser[userId],
        memberIdsByFamily: new Map(
          ownersByUser[userId]
            .filter((owner) => owner.owner === OwnerType.FAMILY)
            .map((owner) => [owner.ownerId, members.get(owner.ownerId) ?? []]),
        ),
        timeZone: request.timeZones?.[userId] ?? DEFAULT_TIME_ZONE,
        userId,
      })),
    });
    const items: NotificationItemInput[] = [];

    for (const userId of targets) {
      const own = lines.get(userId);

      if (own) {
        items.push(...this.itemsOf(userId, own, request));
      }
    }

    return items;
  }

  private itemsOf(
    userId: string,
    lines: DayLines,
    request: CollectRequest,
  ): NotificationItemInput[] {
    const locale = request.locales?.[userId] ?? DEFAULT_LOCALE;
    const base = {
      dueDate: request.localDate,
      module: 'ROUTINE' as const,
      owner: OwnerType.USER,
      ownerId: userId,
      route: '/routines/today',
      userIds: [userId],
    };
    const items: NotificationItemInput[] = [];

    if (lines.today) {
      items.push({
        ...base,
        snapshot: {
          count: lines.today.count,
          description: dayLineText('TODAY', lines.today, locale),
          labels: lines.today.names.map(labelOf),
          more: lines.today.more,
          routineEvent: 'DAY_TODAY',
          timed: lines.today.timed,
        },
        sourceId: 'TODAY',
        state: 'DUE_TODAY',
        type: 'ROUTINE_DAY',
      });
    }

    // Spec 191 FR 21: the second line of the day, "Hábitos: A 8 copos, B ..., C ... +N", only with goal tasks due today.
    if (lines.habits) {
      const labels = lines.habits.names.map((habit) => habitLabel(habit, locale));
      const more = lines.habits.more > 0 ? ` +${lines.habits.more}` : '';

      items.push({
        ...base,
        snapshot: {
          count: lines.habits.count,
          description: `${dayLineText('HABITS', { count: lines.habits.count, timed: 0 }, locale)}: ${labels.join(', ')}${more}`,
          labels,
          more: lines.habits.more,
          routineEvent: 'DAY_HABITS',
        },
        sourceId: 'HABITS',
        state: 'DUE_TODAY',
        type: 'ROUTINE_DAY',
      });
    }

    if (lines.overdue) {
      items.push({
        ...base,
        snapshot: {
          count: lines.overdue.count,
          description: dayLineText('OVERDUE', { count: lines.overdue.count, timed: 0 }, locale),
          labels: lines.overdue.names.map(labelOf),
          labelsLate: lines.overdue.names.flatMap((name, index) =>
            name.lastChance ? [index] : [],
          ),
          lastChance: lines.overdue.lastChance || undefined,
          more: lines.overdue.more,
          routineEvent: 'DAY_OVERDUE',
        },
        sourceId: 'OVERDUE',
        state: 'OVERDUE',
        type: 'ROUTINE_DAY',
      });
    }

    return items;
  }
}
