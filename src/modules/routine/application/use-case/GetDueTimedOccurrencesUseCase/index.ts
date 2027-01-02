import { Inject } from '@nestjs/common';

import {
  DueTimedOccurrencesInput,
  DueTimedOccurrencesSchema,
} from '@routine/application/dto/Notice';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { DayRoutine, DayTask } from '@routine/domain/entity/DayTask';
import { goalDayKey } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineGoalUnit,
  RoutineTimeKind,
} from '@routine/domain/enum';
import {
  IRoutineGoalRepository,
  IRoutineMarkRepository,
  IRoutineNoticeRepository,
  IRoutineSwapRepository,
} from '@routine/domain/repository';
import { markScope } from '@routine/domain/service/MarkScope';
import { computedOwnerOn, ownerKey } from '@routine/domain/service/OccurrenceOwner';
import { recipientsOf, Whose } from '@routine/domain/service/RoutineNoticeRecipients';
import { dueDatesBetween } from '@routine/domain/service/RoutineSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface DueTimedOccurrence {
  dueDate: string;
  // Spec 191 FR 21: the progress of a goal task (amounts as numbers); absent for a task without a goal.
  goal?: { goal: number; total: number; unit: RoutineGoalUnit; unitLabel: null | string };
  ownerUserId: null | string;
  recipients: string[];
  routine: DayRoutine;
  // The computed owner when a per-date override moved the occurrence to someone else.
  swappedFrom: null | string;
  task: DayTask;
  time: string;
  whose: Whose;
}
export interface DueTimedOccurrencesData {
  // `muteKey(routineId, userId)` of every mute on the routines read.
  mutes: Set<string>;
  occurrences: DueTimedOccurrence[];
}

// Spec 180 FR 3-7: the unmarked occurrences of the exact-time tasks in a date range and who they belong to. Four reads (timed
// tasks, marks, overrides of the family tasks, mutes); recipients are pure (`RoutineNoticeRecipients`). The use case knows
// nothing about devices, preferences or time zones: the caller filters the recipients and tests the instants.
export class GetDueTimedOccurrencesUseCase implements UseCaseWithParams<
  DueTimedOccurrencesInput,
  DueTimedOccurrencesData
> {
  constructor(
    @Inject('IRoutineGoalRepository') private readonly goals: IRoutineGoalRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineNoticeRepository') private readonly notices: IRoutineNoticeRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: DueTimedOccurrencesInput): Promise<DueTimedOccurrencesData> {
    const input = validate(DueTimedOccurrencesSchema, params);
    const { from, to } = input;
    const found = await this.marks.findTimedTasks({
      from,
      owners: input.owners,
      routineId: input.routineId,
      to,
    });
    const archivedFamilies = new Set(
      (input.owners ?? [])
        .filter((access) => access.owner === OwnerType.FAMILY && access.archived)
        .map((access) => access.ownerId),
    );
    const timed = found.filter(
      (task) =>
        task.time.kind === RoutineTimeKind.EXACT &&
        task.frequency.kind !== RoutineFrequencyKind.TIMES_PER_WEEK &&
        !(
          task.routine.ownerType === OwnerType.FAMILY && archivedFamilies.has(task.routine.ownerId)
        ),
    );

    if (timed.length === 0) {
      return { mutes: new Set(), occurrences: [] };
    }

    const memberIdsByFamily =
      typeof input.memberIdsByFamily === 'function'
        ? await input.memberIdsByFamily([
            ...new Set(
              timed
                .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
                .map((task) => task.routine.ownerId),
            ),
          ])
        : input.memberIdsByFamily;
    const marks = await this.marks.findMarks({
      from,
      ...markScope(timed),
      taskIds: timed.map((task) => task.id),
      to,
    });
    const tasks = attachFloating(timed, marks);
    const familyTaskIds = tasks
      .filter((task) => task.routine.ownerType === OwnerType.FAMILY)
      .map((task) => task.id);
    const overrides = new Map<string, RoutineTurnOverride>(
      (familyTaskIds.length === 0
        ? []
        : await this.swaps.findOverridesBetween(familyTaskIds, from, to)
      ).map((override) => [ownerKey(override.taskId, override.dueDate), override]),
    );
    const mutes = await this.notices.findMutes([...new Set(tasks.map((task) => task.routine.id))]);
    const marked = new Set(marks.map((mark) => ownerKey(mark.taskId, mark.dueDate)));
    const occurrences: DueTimedOccurrence[] = [];

    for (const task of tasks) {
      if (task.time.kind !== RoutineTimeKind.EXACT) {
        continue;
      }

      const memberIds = new Set(
        task.routine.ownerType === OwnerType.FAMILY
          ? (memberIdsByFamily.get(task.routine.ownerId) ?? [])
          : [],
      );

      for (const dueDate of dueDatesBetween(task, from, to)) {
        if (marked.has(ownerKey(task.id, dueDate))) {
          continue;
        }

        const recipients = recipientsOf({ dueDate, memberIds, overrides, task });
        const rotation =
          task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;
        const computed = computedOwnerOn(task, rotation, dueDate);

        occurrences.push({
          dueDate,
          ownerUserId: recipients.ownerUserId,
          recipients: recipients.userIds,
          routine: task.routine,
          swappedFrom:
            task.routine.ownerType === OwnerType.FAMILY &&
            computed !== null &&
            recipients.ownerUserId !== null &&
            computed !== recipients.ownerUserId
              ? computed
              : null,
          task,
          time: task.time.time,
          whose: recipients.whose,
        });
      }
    }

    return { mutes, occurrences: await this.withGoals(occurrences) };
  }

  // Spec 191 FR 21: the goal days of the goal tasks among the candidates in ONE statement (none without a goal task). A day whose
  // total reached its goal is dropped (no reminder), the others carry their progress.
  private async withGoals(occurrences: DueTimedOccurrence[]): Promise<DueTimedOccurrence[]> {
    const pairs = occurrences
      .filter((occurrence) => occurrence.task.goal !== null)
      .map((occurrence) => ({ dueDate: occurrence.dueDate, taskId: occurrence.task.id }));

    if (pairs.length === 0) {
      return occurrences;
    }

    const days = await this.goals.findDays(pairs);
    const result: DueTimedOccurrence[] = [];

    for (const occurrence of occurrences) {
      const goal = occurrence.task.goal;

      if (goal === null) {
        result.push(occurrence);
        continue;
      }

      const day = days.get(goalDayKey(occurrence.task.id, occurrence.dueDate));
      const goalCents = day?.goalCents ?? goal.amountCents;
      const totalCents = day?.totalCents ?? 0;

      if (totalCents >= goalCents) {
        continue;
      }

      result.push({
        ...occurrence,
        goal: {
          goal: goalCents / 100,
          total: totalCents / 100,
          unit: day?.unit ?? goal.unit,
          unitLabel: day ? day.unitLabel : goal.unitLabel,
        },
      });
    }

    return result;
  }
}
