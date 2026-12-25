import { Inject } from '@nestjs/common';

import { UpcomingRemindersInput, UpcomingRemindersSchema } from '@routine/application/dto/Notice';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { loadReadableRoutine } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  ROUTINE_NOTICES_DAYS_AHEAD,
  ROUTINE_NOTICES_UPCOMING_MAX,
  RoutineFrequencyKind,
  RoutineTimeKind,
} from '@routine/domain/enum';
import {
  IRoutineMarkRepository,
  IRoutineNoticeRepository,
  IRoutineRepository,
  IRoutineSwapRepository,
} from '@routine/domain/repository';
import { addDays, clockIn } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { recipientsOf, swappedAway, Whose } from '@routine/domain/service/RoutineNoticeRecipients';
import { fireAt, inQuiet } from '@routine/domain/service/RoutineReminderPlan';
import { dueDatesBetween } from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface UpcomingReminder {
  dueDate: string;
  // SWAPPED_AWAY wins over QUIET_HOURS (decision 12).
  skipped: 'QUIET_HOURS' | 'SWAPPED_AWAY' | null;
  // The taker of a SWAPPED_AWAY row; the API resolves the name (never an e-mail).
  takenById: null | string;
  taskId: string;
  taskName: string;
  time: string;
  whose: Whose;
}
export interface UpcomingRemindersData {
  muted: boolean;
  routine: RoutineEntity;
  upcoming: UpcomingReminder[];
}

// SWAPPED_AWAY wins over QUIET_HOURS (decision 12).
function skipReason(swappedAway: boolean, quiet: boolean): UpcomingReminder['skipped'] {
  if (swappedAway) {
    return 'SWAPPED_AWAY';
  }

  return quiet ? 'QUIET_HOURS' : null;
}

// Spec 180 FR 18, decision 12: the reminders the viewer would get from one routine in the next 7 local days, with the reason
// of the ones that would not fire. Reads: the readable routine, its exact-time tasks, the marks, the overrides (family only)
// and the mute. Empty when the routine is muted, the type is off or its family is archived (the caller folds the 124 family
// switch into `reminderEnabled`).
export class GetRoutineUpcomingRemindersUseCase implements UseCaseWithParams<
  UpcomingRemindersInput,
  UpcomingRemindersData
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineNoticeRepository') private readonly notices: IRoutineNoticeRepository,
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: UpcomingRemindersInput): Promise<UpcomingRemindersData> {
    const input = validate(UpcomingRemindersSchema, params);
    const routine = await loadReadableRoutine(
      this.routines,
      input.accessibleOwners,
      input.routineId,
    );
    const muted = await this.notices.isMuted(routine.id, input.userId);
    const archived = input.accessibleOwners.some(
      (access) => hasOwnerAccess([access], routine) && access.archived,
    );

    const familyOff =
      routine.owner === OwnerType.FAMILY && input.disabledFamilyIds.includes(routine.ownerId);

    if (muted || !input.reminderEnabled || familyOff || archived || routine.archivedAt !== null) {
      return { muted, routine, upcoming: [] };
    }

    const today = clockIn(input.timeZone, input.now).today;
    const to = addDays(today, ROUTINE_NOTICES_DAYS_AHEAD - 1);
    const loadedTasks = (
      await this.marks.findTimedTasks({ from: today, routineId: routine.id, to })
    ).filter(
      (task) =>
        task.time.kind === RoutineTimeKind.EXACT &&
        task.frequency.kind !== RoutineFrequencyKind.TIMES_PER_WEEK,
    );

    if (loadedTasks.length === 0) {
      return { muted, routine, upcoming: [] };
    }

    const marks = await this.marks.findMarks({
      from: today,
      ...markScope(loadedTasks),
      taskIds: loadedTasks.map((task) => task.id),
      to,
    });
    const tasks = attachFloating(loadedTasks, marks);
    const overrides = new Map<string, RoutineTurnOverride>(
      (routine.owner === OwnerType.FAMILY
        ? await this.swaps.findOverridesBetween(
            tasks.map((task) => task.id),
            today,
            to,
          )
        : []
      ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
    );
    const marked = new Set(marks.map((mark) => ownerKey(mark.taskId, mark.dueDate)));
    // The viewer reads the routine, so they are an accepted member of its family: the only recipient the list needs.
    const memberIds = new Set([input.userId]);
    const rows: { at: Date; row: UpcomingReminder }[] = [];

    for (const task of tasks) {
      if (task.time.kind !== RoutineTimeKind.EXACT) {
        continue;
      }

      for (const dueDate of dueDatesBetween(task, today, to)) {
        if (marked.has(ownerKey(task.id, dueDate))) {
          continue;
        }

        const at = fireAt(dueDate, task.time.time, input.timeZone, input.toInstant);

        if (at.getTime() <= input.now.getTime()) {
          continue;
        }

        const recipients = recipientsOf({ dueDate, memberIds, overrides, task });
        const away = swappedAway({ dueDate, overrides, task, userId: input.userId });

        if (!away && !recipients.userIds.includes(input.userId)) {
          continue;
        }

        rows.push({
          at,
          row: {
            dueDate,
            skipped: skipReason(away !== null, inQuiet(at, input.quiet, input.timeZone)),
            takenById: away?.takenById ?? null,
            taskId: task.id,
            taskName: task.name,
            time: task.time.time,
            whose: away ? 'MINE' : recipients.whose,
          },
        });
      }
    }

    rows.sort(
      (a, b) => a.at.getTime() - b.at.getTime() || a.row.taskName.localeCompare(b.row.taskName),
    );

    return {
      muted,
      routine,
      upcoming: rows.slice(0, ROUTINE_NOTICES_UPCOMING_MAX).map((entry) => entry.row),
    };
  }
}
