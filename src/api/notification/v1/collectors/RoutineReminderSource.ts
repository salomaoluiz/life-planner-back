import { Injectable } from '@nestjs/common';

import {
  INotificationReminderSource,
  ReminderInput,
  ReminderUser,
} from '@api/notification/v1/collectors/types';
import { FindFamilyMemberUserIdsUseCase } from '@family/application/use-case/FindFamilyMemberUserIdsUseCase';
import { FindUsersWithDeviceUseCase } from '@notification/application/use-case/FindUsersWithDeviceUseCase';
import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { addDaysToDate, localToInstant } from '@notification/domain/service/NotificationClock';
import {
  DueTimedOccurrence,
  GetDueTimedOccurrencesUseCase,
} from '@routine/application/use-case/GetDueTimedOccurrencesUseCase';
import { muteKey } from '@routine/domain/repository';
import {
  fireAt,
  groupKey,
  inQuiet,
  inWindow,
  lateAt,
} from '@routine/domain/service/RoutineReminderPlan';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

// Spec 180 decision 3: any zone offset is below 24 h, so the UTC dates today -1 to +1 hold every local due date of the window.
const DATE_RANGE_DAYS = 1;

interface Plan {
  // Users with an enabled device that are a recipient of at least one occurrence that is not muted for them.
  candidates: string[];
  mutes: Set<string>;
  occurrences: DueTimedOccurrence[];
}

// Spec 180 FR 4-10, 14: the on-time reminder and the overdue push of every exact-time occurrence, for the users the tick
// loaded. ONE batched read per tick (tasks, family members, devices, marks, overrides, mutes), cached by the tick instant: the
// 200-user pages of the same tick read nothing more. Nothing is stored in advance.
@Injectable()
export class RoutineReminderSource implements INotificationReminderSource {
  private cache?: { at: number; plan: Promise<Plan> };

  constructor(
    private readonly findFamilyMemberUserIdsUseCase: FindFamilyMemberUserIdsUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly findUsersWithDeviceUseCase: FindUsersWithDeviceUseCase,
    private readonly getDueTimedOccurrencesUseCase: GetDueTimedOccurrencesUseCase,
  ) {}

  async candidateUserIds(now: Date): Promise<string[]> {
    return (await this.planOf(now)).candidates;
  }

  private async load(now: Date): Promise<Plan> {
    const today = now.toISOString().slice(0, 10);
    const { mutes, occurrences } = await this.getDueTimedOccurrencesUseCase.execute({
      from: addDaysToDate(today, -DATE_RANGE_DAYS),
      memberIdsByFamily: async (familyIds) =>
        this.findFamilyMemberUserIdsUseCase.execute({ familyIds }),
      to: addDaysToDate(today, DATE_RANGE_DAYS),
    });
    const recipients = new Set<string>();

    for (const occurrence of occurrences) {
      for (const userId of occurrence.recipients) {
        if (!mutes.has(muteKey(occurrence.routine.id, userId))) {
          recipients.add(userId);
        }
      }
    }

    const withDevice = await this.findUsersWithDeviceUseCase.execute({ userIds: [...recipients] });

    return {
      candidates: [...recipients].filter((userId) => withDevice.has(userId)),
      mutes,
      occurrences,
    };
  }

  private async planOf(now: Date): Promise<Plan> {
    if (this.cache?.at !== now.getTime()) {
      this.cache = { at: now.getTime(), plan: this.load(now) };
    }

    return this.cache.plan;
  }

  async remind(users: ReminderUser[], now: Date): Promise<ReminderInput[]> {
    if (users.length === 0) {
      return [];
    }

    const plan = await this.planOf(now);
    const byUser = new Map(users.map((user) => [user.userId, user]));
    const due: {
      fire: Date;
      kind: 'LATE' | 'REMINDER';
      occurrence: DueTimedOccurrence;
      user: ReminderUser;
    }[] = [];

    for (const occurrence of plan.occurrences) {
      for (const userId of occurrence.recipients) {
        const user = byUser.get(userId);

        if (!user || plan.mutes.has(muteKey(occurrence.routine.id, userId))) {
          continue;
        }

        const quiet = { endMinute: user.quietEndMinute, startMinute: user.quietStartMinute };
        const reminderAt = fireAt(
          occurrence.dueDate,
          occurrence.time,
          user.timeZone,
          localToInstant,
        );
        const lateInstant = lateAt(reminderAt);

        if (inWindow(reminderAt, now) && !inQuiet(reminderAt, quiet, user.timeZone)) {
          due.push({ fire: reminderAt, kind: 'REMINDER', occurrence, user });
        }

        if (inWindow(lateInstant, now) && !inQuiet(lateInstant, quiet, user.timeZone)) {
          due.push({ fire: lateInstant, kind: 'LATE', occurrence, user });
        }
      }
    }

    if (due.length === 0) {
      return [];
    }

    const partnerIds = [
      ...new Set(
        due.flatMap((entry) =>
          entry.occurrence.whose === 'SEVERAL' ? entry.occurrence.recipients : [],
        ),
      ),
    ];
    const names = new Map(
      (await this.findUsersByIdsUseCase.execute({ ids: partnerIds })).map((user) => [
        user.id,
        user.name,
      ]),
    );

    return due.map((entry) => this.toReminder(entry, names));
  }

  private toReminder(
    entry: {
      fire: Date;
      kind: 'LATE' | 'REMINDER';
      occurrence: DueTimedOccurrence;
      user: ReminderUser;
    },
    names: Map<string, string>,
  ): ReminderInput {
    const { fire, kind, occurrence, user } = entry;
    const { dueDate, routine, task, time, whose } = occurrence;
    const late = kind === 'LATE';
    const others = occurrence.recipients.filter((userId) => userId !== user.userId).sort();
    const item: NotificationItemInput = {
      dueDate,
      groupKey: groupKey(kind, user.userId, fire),
      module: 'ROUTINE',
      owner: routine.ownerType === OwnerType.FAMILY ? OwnerType.FAMILY : OwnerType.USER,
      ownerId: routine.ownerId,
      route: `/routines/today?date=${dueDate}&task=${task.id}`,
      snapshot: {
        description: task.name,
        ...(occurrence.goal
          ? {
              goal: {
                goal: occurrence.goal.goal,
                total: occurrence.goal.total,
                unit: occurrence.goal.unit,
                ...(occurrence.goal.unitLabel === null
                  ? {}
                  : { unitLabel: occurrence.goal.unitLabel }),
              },
            }
          : {}),
        more: whose === 'SEVERAL' && others.length > 1 ? others.length - 1 : undefined,
        partnerName: whose === 'SEVERAL' ? (names.get(others[0]) ?? undefined) : undefined,
        routineEvent: late ? 'LATE' : 'REMINDER',
        routineName: routine.name,
        taskId: task.id,
        taskName: task.name,
        timeOfDay: time,
        whose,
      },
      sourceId: `${late ? 'LATE:' : ''}${task.id}:${time}`,
      state: late ? 'OVERDUE' : 'DUE_TODAY',
      type: late ? 'ROUTINE_ALERT' : 'ROUTINE_REMINDER',
      userIds: [user.userId],
    };

    return { anticipated: false, fireAt: fire, item, userId: user.userId };
  }
}
