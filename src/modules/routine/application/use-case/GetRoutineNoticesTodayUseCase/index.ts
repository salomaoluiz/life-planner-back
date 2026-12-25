import { Inject } from '@nestjs/common';

import { NoticesTodayInput, NoticesTodaySchema } from '@routine/application/dto/Notice';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import { RoutineFrequencyKind, RoutineTimeKind } from '@routine/domain/enum';
import {
  IRoutineMarkRepository,
  IRoutineNoticeRepository,
  IRoutineSwapRepository,
  muteKey,
} from '@routine/domain/repository';
import { clockIn } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { buildDayLines } from '@routine/domain/service/RoutineDayLines';
import { recipientsOf } from '@routine/domain/service/RoutineNoticeRecipients';
import { fireAt, inQuiet, lateAt, sortItems } from '@routine/domain/service/RoutineReminderPlan';
import { isDueOn } from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface TodayPreviewItem {
  // Tasks of the grouped push (1 for a single task); the summary row counts 1.
  count: number;
  kind: 'LATE' | 'REMINDER' | 'SUMMARY';
  // Local minute of the day the push would leave (the summary at the user's summary time).
  minute: number;
  // Routine and task names, ordered; empty on the summary row.
  names: string[];
  // The lines of the summary row (`today`, `overdue`, `timed` counts), absent on the other rows.
  summary?: { overdue: number; timed: number; today: number };
  type: 'ROUTINE_ALERT' | 'ROUTINE_DAY' | 'ROUTINE_REMINDER';
}

const KIND_ORDER: Record<TodayPreviewItem['kind'], number> = { LATE: 1, REMINDER: 0, SUMMARY: 2 };

// Spec 180 FR 21, decision 13: what the user would receive over the WHOLE local day (past rows included), assuming the three
// types are on (the client filters by `type`), the mute and the quiet hours applied. Four reads (day tasks, marks, overrides,
// mutes); the texts are the API's, this returns structured rows ordered by minute then kind.
export class GetRoutineNoticesTodayUseCase implements UseCaseWithParams<
  NoticesTodayInput,
  TodayPreviewItem[]
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineNoticeRepository') private readonly notices: IRoutineNoticeRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: NoticesTodayInput): Promise<TodayPreviewItem[]> {
    const input = validate(NoticesTodaySchema, params);
    const owners = input.accessibleOwners.filter((access) => !access.archived);
    const loadedTasks = await this.marks.findDayTasks(owners);

    if (loadedTasks.length === 0) {
      return [];
    }

    const clock = clockIn(input.timeZone, input.now);
    const today = clock.today;
    const marks = await this.marks.findMarks({
      from: today,
      ...markScope(loadedTasks),
      taskIds: loadedTasks.map((task) => task.id),
      to: today,
    });
    const tasks = attachFloating(loadedTasks, marks);
    const familyTaskIds = tasks
      .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
      .map((task) => task.id);
    const overrides = new Map<string, RoutineTurnOverride>(
      (familyTaskIds.length === 0
        ? []
        : await this.swaps.findOverridesBetween(familyTaskIds, today, today)
      ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
    );
    const mutes = await this.notices.findMutes([...new Set(tasks.map((task) => task.routine.id))]);
    const muted = new Set(
      tasks
        .map((task) => task.routine.id)
        .filter((routineId) => mutes.has(muteKey(routineId, input.userId))),
    );
    const marked = new Set(marks.map((mark) => ownerKey(mark.taskId, mark.dueDate)));
    // The user is the only recipient that matters and a member of every family they read: no member list is needed.
    const memberIdsByFamily = new Map(
      owners
        .filter((access) => access.owner === OwnerType.FAMILY)
        .map((access) => [access.ownerId, new Set([input.userId])]),
    );
    const timed: { at: Date; routineName: string; taskName: string }[] = [];

    for (const task of tasks) {
      if (
        task.time.kind !== RoutineTimeKind.EXACT ||
        task.frequency.kind === RoutineFrequencyKind.TIMES_PER_WEEK ||
        muted.has(task.routine.id) ||
        marked.has(ownerKey(task.id, today)) ||
        !isDueOn(task, today)
      ) {
        continue;
      }

      const { userIds } = recipientsOf({
        dueDate: today,
        memberIds: memberIdsByFamily.get(task.routine.ownerId) ?? new Set<string>(),
        overrides,
        task,
      });

      if (userIds.includes(input.userId)) {
        timed.push({
          at: fireAt(today, task.time.time, input.timeZone, input.toInstant),
          routineName: task.routine.name,
          taskName: task.name,
        });
      }
    }

    const items: TodayPreviewItem[] = [
      ...this.group(timed, 'REMINDER', input, today),
      ...this.group(
        timed.map((entry) => ({ ...entry, at: lateAt(entry.at) })),
        'LATE',
        input,
        today,
      ),
    ];
    const lines = buildDayLines({
      clock,
      marks,
      memberIdsByFamily,
      mutedRoutineIds: muted,
      now: input.now,
      overrides,
      tasks,
      userId: input.userId,
    });

    if (lines.today || lines.overdue) {
      items.push({
        count: 1,
        kind: 'SUMMARY',
        minute: input.summaryMinute,
        names: [],
        summary: {
          overdue: lines.overdue?.count ?? 0,
          timed: lines.today?.timed ?? 0,
          today: lines.today?.count ?? 0,
        },
        type: 'ROUTINE_DAY',
      });
    }

    return items.sort((a, b) => a.minute - b.minute || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  }

  // One row per push: the entries that leave at the same minute, the ones inside the quiet hours or on another local day dropped.
  private group(
    entries: { at: Date; routineName: string; taskName: string }[],
    kind: 'LATE' | 'REMINDER',
    input: { quiet: { endMinute: number; startMinute: number }; timeZone: string },
    today: string,
  ): TodayPreviewItem[] {
    const byMinute = new Map<number, { routineName: string; taskName: string }[]>();

    for (const entry of entries) {
      const local = clockIn(input.timeZone, entry.at);

      if (local.today !== today || inQuiet(entry.at, input.quiet, input.timeZone)) {
        continue;
      }

      byMinute.set(local.minutes, [
        ...(byMinute.get(local.minutes) ?? []),
        { routineName: entry.routineName, taskName: entry.taskName },
      ]);
    }

    return [...byMinute].map(([minute, group]) => {
      const sorted = sortItems(group);

      return {
        count: sorted.length,
        kind,
        minute,
        names: sorted.map((entry) => entry.taskName),
        type: kind === 'LATE' ? 'ROUTINE_ALERT' : 'ROUTINE_REMINDER',
      };
    });
  }
}
