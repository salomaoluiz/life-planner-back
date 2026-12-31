import { ForbiddenException, Inject } from '@nestjs/common';

import { HomeQueryInput, HomeQuerySchema } from '@routine/application/dto/Home';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  OccurrenceStateValue,
  ROUTINE_HOME_PENDING_LIMIT,
  ROUTINE_HOME_WEEK_GOALS_LIMIT,
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineMarkStatus,
  SWAP_FEEDBACK_HOURS,
} from '@routine/domain/enum';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import {
  build,
  listOpenPast,
  myOverdueCount,
  OccurrenceData,
} from '@routine/domain/service/DayOccurrences';
import { addDays } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { isMine } from '@routine/domain/service/OnlyMine';
import { comparePending, compareWeekGoals } from '@routine/domain/service/RoutineHomeOrder';
import { countIncoming } from '@routine/domain/service/SwapView';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface HomeData {
  hasRoutines: boolean;
  pending: OccurrenceData[];
  pendingTotal: number;
  summary: {
    done: number;
    due: number;
    incomingRequests: number;
    myOverdue: number;
    skipped: number;
    tomorrowDue: number;
  };
  today: string;
  weekGoals: OccurrenceData[];
  weekGoalsTotal: number;
}

const EMPTY_SUMMARY: HomeData['summary'] = {
  done: 0,
  due: 0,
  incomingRequests: 0,
  myOverdue: 0,
  skipped: 0,
  tomorrowDue: 0,
};

// Spec 181 FR 1-9: today's progress of the "Only mine" set, the next pending rows and the week goals in ONE read. Same reads as
// the day (tasks, marks, overrides of family tasks, requests of the viewer; the last two only when there is a family); the
// rest is the pure `DayOccurrences.build` and the home rules.
export class GetRoutineHomeUseCase implements UseCaseWithParams<HomeQueryInput, HomeData> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: HomeQueryInput): Promise<HomeData> {
    const input = validate(HomeQuerySchema, params);
    const { clock, userId } = input;
    const viewerId = userId;

    return withRoutineErrors(async () => {
      const readable = input.accessibleOwners.filter(
        (access) => !(access.owner === OwnerType.FAMILY && access.archived === true),
      );
      let owners = readable;

      if (input.ownerIds !== undefined) {
        const wanted = new Set(input.ownerIds);

        if (input.ownerIds.some((id) => !input.accessibleOwners.some((a) => a.ownerId === id))) {
          throw new ForbiddenException();
        }

        owners = readable.filter((access) => wanted.has(access.ownerId));
      }

      if (owners.length === 0) {
        return {
          hasRoutines: false,
          pending: [],
          pendingTotal: 0,
          summary: { ...EMPTY_SUMMARY },
          today: clock.today,
          weekGoals: [],
          weekGoalsTotal: 0,
        };
      }

      const now = input.now ?? new Date();
      const today = clock.today;
      const tomorrow = addDays(today, 1);
      const loadedTasks = await this.marks.findDayTasks(owners);
      const from = addDays(today, -ROUTINE_MARK_WINDOW_DAYS);
      const to = addDays(tomorrow, ROUTINE_MARK_WINDOW_DAYS);
      const marks = await this.marks.findMarks({
        from,
        ...markScope(loadedTasks),
        taskIds: loadedTasks.map((task) => task.id),
        to,
      });
      const tasks = attachFloating(loadedTasks, marks);
      const familyTaskIds = tasks
        .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
        .map((task) => task.id);
      const overrides = new Map<string, RoutineTurnOverride>(
        familyTaskIds.length === 0
          ? []
          : (await this.swaps.findOverridesBetween(familyTaskIds, from, to)).map((override) => [
              ownerKey(override.taskId, override.dueDate),
              override,
            ]),
      );
      const familyIds = [
        ...new Set(
          owners.filter((access) => access.owner === OwnerType.FAMILY).map((a) => a.ownerId),
        ),
      ];
      const { dismissed, requests } =
        familyIds.length === 0
          ? { dismissed: new Map<string, string[]>(), requests: [] as RoutineSwapRequestEntity[] }
          : await this.swaps.findRequestsForFamilies({
              familyIds,
              since: new Date(now.getTime() - SWAP_FEEDBACK_HOURS * 3_600_000),
              userId: viewerId,
            });
      const common = { clock, marks, now, overrides, requests, tasks, viewerId };
      const day = build({ ...common, date: today });
      const next = build({ ...common, date: tomorrow });
      const mine = day.items.filter((item) => isMine(item, viewerId));
      const due = mine.filter((item) => item.week === null);
      const pending = due
        .filter(
          (item) =>
            item.mark === null &&
            (item.state === OccurrenceStateValue.PENDING ||
              item.state === OccurrenceStateValue.OVERDUE),
        )
        .sort(comparePending);
      const goals = mine
        .filter((item) => item.week !== null && item.week.done < item.week.target)
        .sort((a, b) =>
          compareWeekGoals(
            { task: a.task, week: a.week as NonNullable<OccurrenceData['week']> },
            { task: b.task, week: b.week as NonNullable<OccurrenceData['week']> },
          ),
        );
      // One definition of OVERDUE: the same open-past list the day builds, bounded to the earlier days.
      const open = listOpenPast({ clock, marks, now, overrides, tasks, viewerId });
      const archivedFamilyIds = new Set(
        input.accessibleOwners
          .filter((access) => access.owner === OwnerType.FAMILY && access.archived === true)
          .map((access) => access.ownerId),
      );

      return {
        hasRoutines: tasks.length > 0,
        pending: pending.slice(0, ROUTINE_HOME_PENDING_LIMIT),
        pendingTotal: pending.length,
        summary: {
          done: due.filter((item) => item.mark?.status === RoutineMarkStatus.DONE).length,
          due: due.length,
          incomingRequests: countIncoming(requests, {
            archivedFamilyIds,
            dismissed,
            now,
            viewerId,
          }),
          myOverdue: myOverdueCount(open, viewerId, today),
          skipped: due.filter((item) => item.mark?.status === RoutineMarkStatus.SKIPPED).length,
          tomorrowDue: next.items.filter((item) => item.week === null && isMine(item, viewerId))
            .length,
        },
        today,
        weekGoals: goals.slice(0, ROUTINE_HOME_WEEK_GOALS_LIMIT),
        weekGoalsTotal: goals.length,
      };
    });
  }
}
