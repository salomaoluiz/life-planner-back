import { Inject } from '@nestjs/common';

import { UpdateTaskInput, UpdateTaskSchema } from '@routine/application/dto/Routine';
import {
  assertRoutineWritable,
  loadReadableTask,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskGoal, sameGoal } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import {
  RecurrenceUnit,
  ROUTINE_LIMITS,
  RoutineAssignmentMode,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
  RoutineScheduleMode,
  RoutineSwapResolution,
} from '@routine/domain/enum';
import {
  IRoutineMarkRepository,
  IRoutineRepository,
  IRoutineRoomRepository,
  IRoutineStockRepository,
  IRoutineSwapRepository,
  RoutineRotationWrite,
  RoutineTaskUpdate,
} from '@routine/domain/repository';
import { attach } from '@routine/domain/service/FloatingSchedule';
import { GoalRules } from '@routine/domain/service/GoalRules';
import {
  anchorFor,
  assertValid,
  currentStart,
  shouldReanchor,
} from '@routine/domain/service/RotationRules';
import {
  assertAssigneesForOwner,
  assertDates,
  assertLastDoneBefore,
  assertScheduleMode,
  assertTaskRoom,
  assertWeight,
} from '@routine/domain/service/RoutineRules';
import { ScheduledTask } from '@routine/domain/service/RoutineSchedule';
import { assertLinks } from '@routine/domain/service/RoutineStockLinkRules';
import { changesDueDates } from '@routine/domain/service/ScheduleChange';
import { overrideStillValid, ownershipChanged } from '@routine/domain/service/SwapCascade';
import { parseTaskFrequency, TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { parseTaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

type Input = ReturnType<typeof UpdateTaskSchema.parse>;

// Spec 191: the goal before and after an edit that changed it (the API layer recomputes today's goal day from it).
export type UpdatedTask = {
  goalChanged?: { after: null | RoutineTaskGoal; before: null | RoutineTaskGoal };
} & RoutineTaskEntity;

// Spec 173 FR 18: edit any subset (frequency, time and assignees replace in full), or archive / reactivate alone.
export class UpdateRoutineTaskUseCase implements UseCaseWithParams<UpdateTaskInput, UpdatedTask> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineRoomRepository') private readonly rooms: IRoutineRoomRepository,
    @Inject('IRoutineStockRepository') private readonly stock: IRoutineStockRepository,
  ) {}

  private async archive(task: RoutineTaskEntity, archived: boolean): Promise<RoutineTaskEntity> {
    if (archived === (task.archivedAt !== null)) {
      return task;
    }

    if (archived) {
      const archivedTask = await this.routines.updateTask(task.id, { archivedAt: new Date() });

      // Spec 177 FR 17: archiving cancels the OPEN requests; the overrides stay (they come back with the reactivation).
      await this.swaps.cancelOpenForTask(task.id, RoutineSwapResolution.TASK_EDITED);

      return archivedTask;
    }

    // Reactivating checks the name rule and the limit again.
    await this.assertNameFree(task.routineId, task.name, task.id);

    if ((await this.routines.countActiveTasks(task.routineId)) >= ROUTINE_LIMITS.tasks) {
      throw routineRefusal(RoutineErrorCode.TASK_LIMIT, 'Too many tasks');
    }

    return this.routines.updateTask(task.id, { archivedAt: null });
  }

  private async assertNameFree(routineId: string, name: string, exceptId: string): Promise<void> {
    if (await this.routines.existsTaskName(routineId, name, exceptId)) {
      throw routineRefusal(RoutineErrorCode.TASK_NAME_TAKEN, 'A task with this name exists');
    }
  }

  private async changes(
    task: RoutineTaskEntity,
    routine: RoutineEntity,
    input: Input,
  ): Promise<{ marks: RoutineTaskMarkEntity[]; update: RoutineTaskUpdate }> {
    const weight = assertWeight({
      current: task.weight,
      ownerType: routine.owner,
      weight: input.weight,
    });
    const mode = input.scheduleMode ?? task.scheduleMode;
    const floating = mode === RoutineScheduleMode.FROM_LAST_DONE;
    const modeChanged = mode !== task.scheduleMode;
    const frequency =
      input.frequency === undefined ? undefined : parseTaskFrequency(input.frequency, { floating });
    const effective = frequency ?? task.frequency;
    const stored = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;

    // Spec 185: the mode and the frequency go together; switching back needs the weekdays the mode dropped.
    assertScheduleMode({
      frequency: effective,
      mode,
      rotationUnit: input.rotation === null ? undefined : (input.rotation ?? stored)?.unit,
    });

    if (
      !floating &&
      effective.kind === RoutineFrequencyKind.INTERVAL &&
      effective.unit === RecurrenceUnit.WEEK &&
      effective.weekdays.length === 0
    ) {
      throw routineRefusal(
        RoutineErrorCode.FREQUENCY_INVALID,
        'A weekly task on a fixed calendar needs weekdays',
      );
    }

    // The marks of a task counting from the last time done decide its anchor (one read, only for that mode).
    const marks = floating
      ? await this.marks.findTaskMarks({
          floating: true,
          from: input.clock.today,
          once: false,
          taskId: task.id,
          to: input.clock.today,
        })
      : [];
    const hasMarks = marks.length > 0;
    const lastDone = this.lastDoneChange({ floating, hasMarks, input, mode, task });
    const startDate = this.startDateFor({ hasMarks, input, lastDone, modeChanged, task });
    const time = input.time === undefined ? undefined : parseTaskTimeOfDay(input.time);
    const kind = effective.kind;
    // Going to ONCE drops the end date; the other kinds keep it unless the client sends one.
    const dropsEnd = kind === RoutineFrequencyKind.ONCE && task.endDate !== null;
    const endDate = input.endDate === undefined && dropsEnd ? null : input.endDate;
    const touchesDates =
      frequency !== undefined ||
      startDate !== undefined ||
      input.endDate !== undefined ||
      modeChanged;

    if (touchesDates) {
      assertDates(
        startDate ?? task.startDate,
        endDate === undefined ? task.endDate : endDate,
        kind,
      );
    }

    if (input.roomId) {
      assertTaskRoom(await this.rooms.findById(input.roomId), routine);
    }

    const rotationChange = await this.rotationChange({
      floating,
      frequency,
      input,
      kind,
      modeChanged,
      routine,
      stored: task,
      task: attach(
        {
          endDate: endDate === undefined ? task.endDate : endDate,
          frequency: effective,
          lastDoneBefore: lastDone.value,
          scheduleMode: mode,
          startDate: startDate ?? task.startDate,
        },
        marks,
      ),
    });
    let assigneeIds: string[] | undefined;

    if (rotationChange.assigneeIds !== 'plain') {
      assigneeIds = rotationChange.assigneeIds;
    } else if (input.assigneeIds !== undefined) {
      assigneeIds = assertAssigneesForOwner({
        assigneeIds: input.assigneeIds,
        memberIds:
          routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : [],
        ownerType: routine.owner,
        ownerUserId: input.userId,
      });
    }

    if (input.name !== undefined) {
      await this.assertNameFree(task.routineId, input.name, task.id);
    }

    // Spec 191 FR 2, 4: a goal sent is checked against the task as edited; `null` removes it; a goal task edited to a frequency or
    // mode that takes none is refused (the person removes the goal first).
    const goal = this.goalOf({ effective, input, mode, routine, task });

    // Spec 182 FR 26: a frequency, mode or start date edit that moves the due dates restarts the history count today.
    const scheduleChanged =
      changesDueDates(task, {
        frequency: effective,
        scheduleMode: mode,
        startDate: startDate ?? task.startDate,
      }) || lastDone.changed;

    return {
      marks,
      update: {
        assigneeIds,
        endDate,
        expectedAssigneeIds: input.expectedAssigneeIds,
        frequency,
        ...(goal === undefined ? {} : { goal }),
        ...(lastDone.write === undefined ? {} : { lastDoneBefore: lastDone.write }),
        ...(input.maintenance === undefined ? {} : { maintenance: input.maintenance }),
        name: input.name,
        notes: input.notes,
        ...(input.roomId === undefined ? {} : { roomId: input.roomId }),
        ...(rotationChange.rotation === undefined ? {} : { rotation: rotationChange.rotation }),
        ...(scheduleChanged ? { scheduleChangedOn: input.clock.today } : {}),
        ...(modeChanged ? { scheduleMode: mode } : {}),
        startDate,
        ...(input.stockMode === undefined ? {} : { stockMode: input.stockMode }),
        time,
        weight,
      },
    };
  }

  // Spec 175 FR 5-10 and decision 7: what the write does to the rotation and to the assignee rows.
  async execute(params: UpdateTaskInput): Promise<UpdatedTask> {
    const input = validate(UpdateTaskSchema, params);

    return withRoutineErrors(async () => {
      const { routine, task } = await loadReadableTask(
        this.routines,
        input.accessibleOwners,
        input.taskId,
      );

      assertRoutineWritable(routine, input.accessibleOwners);

      if (input.archived !== undefined) {
        return this.archive(task, input.archived);
      }

      if (task.archivedAt !== null) {
        throw routineRefusal(RoutineErrorCode.TASK_ARCHIVED, 'The task is archived');
      }

      const { marks, update } = await this.changes(task, routine, input);
      // Spec 186: the whole list is checked before anything is written; sending it re-stores each unit from the item (AC 168).
      const links =
        input.stockItems === undefined
          ? undefined
          : assertLinks(input.stockItems, input.stockFacts ?? new Map(), {
              id: routine.ownerId,
              type: routine.owner,
            }).map((link, position) => ({ ...link, position }));
      const stored = await this.routines.updateTask(task.id, update);

      if (links !== undefined) {
        await this.stock.replaceLinks(task.id, links);
      }

      const updated = links === undefined ? stored : { ...stored, stockLinks: links };

      if (routine.owner === OwnerType.FAMILY) {
        await this.afterEdit(task, updated, routine, input);
      }

      // Spec 185: a task counting from the last time done answers with its open date (the view reads `floating`).
      const attached = attach(updated, marks);

      return sameGoal(task.goal, updated.goal)
        ? attached
        : { ...attached, goalChanged: { after: updated.goal, before: task.goal } };
    });
  }

  // Spec 191: undefined = the goal is not touched by this edit, null = removed, an object = the new goal.
  private goalOf(params: {
    effective: TaskFrequency;
    input: Input;
    mode: RoutineScheduleMode;
    routine: RoutineEntity;
    task: RoutineTaskEntity;
  }): null | RoutineTaskGoal | undefined {
    const { effective, input, mode, routine, task } = params;
    const ctx = { frequencyKind: effective.kind, ownerType: routine.owner, scheduleMode: mode };

    if (input.goal === null) {
      return null;
    }

    if (input.goal !== undefined) {
      return GoalRules.assertGoal(input.goal, ctx);
    }

    if (task.goal !== null) {
      // Still a personal INTERVAL + CALENDAR task: the goal stays as it is.
      GoalRules.assertGoal(
        {
          amount: task.goal.amountCents / 100,
          unit: task.goal.unit,
          unitLabel: task.goal.unitLabel,
        },
        ctx,
      );
    }

    return undefined;
  }

  // Spec 185 FR 14: `value` is the last time done after the edit, `write` what the update stores (undefined: unchanged). It is
  // ignored once the task has a mark, cleared with the mode.
  private lastDoneChange(params: {
    floating: boolean;
    hasMarks: boolean;
    input: Input;
    mode: RoutineScheduleMode;
    task: RoutineTaskEntity;
  }): { changed: boolean; value: null | string; write: null | string | undefined } {
    const { floating, hasMarks, input, mode, task } = params;

    assertLastDoneBefore(input.lastDoneBefore, mode, input.clock.today);

    if (!floating) {
      return {
        changed: false,
        value: null,
        write: task.lastDoneBefore === null ? undefined : null,
      };
    }

    if (input.lastDoneBefore === undefined || hasMarks) {
      return { changed: false, value: task.lastDoneBefore, write: undefined };
    }

    return {
      changed: input.lastDoneBefore !== task.lastDoneBefore,
      value: input.lastDoneBefore,
      write: input.lastDoneBefore,
    };
  }

  // Spec 185 decision 18: in the new mode an earlier "last done" pulls the start date back to it, and a task switched with nothing
  // to count from starts today. A date the client sent always wins. Undefined: the start date stays.
  private startDateFor(params: {
    hasMarks: boolean;
    input: Input;
    lastDone: { value: null | string };
    modeChanged: boolean;
    task: RoutineTaskEntity;
  }): string | undefined {
    const { hasMarks, input, lastDone, modeChanged, task } = params;

    if (input.startDate !== undefined) {
      return input.startDate;
    }

    const floating =
      (input.scheduleMode ?? task.scheduleMode) === RoutineScheduleMode.FROM_LAST_DONE;

    if (!floating || hasMarks) {
      return undefined;
    }

    if (lastDone.value !== null && input.lastDoneBefore !== undefined) {
      return lastDone.value < task.startDate || modeChanged ? lastDone.value : undefined;
    }

    return modeChanged && lastDone.value === null ? input.clock.today : undefined;
  }

  // Spec 177 FR 16: a change of who owns what cancels the task's OPEN requests; overrides that no longer hold are deleted
  // (an end date before an override date included). Name, note, time and weight keep both. It runs in the transaction of the
  // route, after the task row was updated (that update holds the row lock a concurrent accept waits on, then finds it stale).
  private async afterEdit(
    before: RoutineTaskEntity,
    after: RoutineTaskEntity,
    routine: RoutineEntity,
    input: Input,
  ): Promise<void> {
    const changed = ownershipChanged(before, after, input.clock.today);

    if (changed) {
      await this.swaps.cancelOpenForTask(after.id, RoutineSwapResolution.TASK_EDITED);
    }

    if (changed || before.endDate !== after.endDate) {
      const memberIds = await input.loadMemberIds(routine.ownerId);

      await this.swaps.deleteOverridesOutsideSchedule(after.id, (override) =>
        overrideStillValid(after, override, memberIds),
      );
    }
  }

  private async rotationChange(params: {
    floating: boolean;
    frequency: TaskFrequency | undefined;
    input: Input;
    kind: RoutineFrequencyKind;
    modeChanged: boolean;
    routine: RoutineEntity;
    // The task as edited (with its floating state), for the anchor of the rotation.
    task: ScheduledTask;
    // The task as stored.
    stored: RoutineTaskEntity;
  }): Promise<{
    assigneeIds: 'plain' | string[] | undefined;
    rotation: null | RoutineRotationWrite | undefined;
  }> {
    const { floating, frequency, input, kind, modeChanged, routine } = params;
    const task = params.stored;
    const scheduled = params.task;
    const stored = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;

    if (input.rotation === null) {
      // Back to ASSIGNEES: the sent assignees (default none) replace the rotation.
      return {
        assigneeIds: stored === null && input.assigneeIds === undefined ? undefined : 'plain',
        rotation: null,
      };
    }

    if (input.rotation !== undefined) {
      const memberIds =
        routine.owner === OwnerType.FAMILY ? await input.loadMemberIds(routine.ownerId) : [];
      const { startPosition } = assertValid({
        familyMemberIds: memberIds,
        floating,
        frequencyKind: kind,
        hasAssignees: (input.assigneeIds ?? []).length > 0,
        ownerType: routine.owner,
        rotation: input.rotation,
      });
      const anchor = anchorFor({ clock: input.clock, startPosition, task: scheduled });

      return {
        assigneeIds: [],
        rotation: { ...anchor, memberIds: input.rotation.memberIds, unit: input.rotation.unit },
      };
    }

    if (stored === null) {
      return { assigneeIds: 'plain', rotation: undefined };
    }

    // A rotation task edited without `rotation`: the stored rotation must still be valid for the new settings.
    if (kind === RoutineFrequencyKind.ONCE) {
      throw routineRefusal(
        RoutineErrorCode.ROTATION_NOT_ALLOWED,
        'A rotation needs a repeating task',
      );
    }

    if ((input.assigneeIds ?? []).length > 0) {
      throw routineRefusal(
        RoutineErrorCode.ROTATION_WITH_ASSIGNEES,
        'A rotation task has no assignees',
      );
    }

    if (kind === RoutineFrequencyKind.TIMES_PER_WEEK && stored.unit !== RoutineRotationUnit.WEEK) {
      throw routineRefusal(
        RoutineErrorCode.ROTATION_UNIT_INVALID,
        'A weekly target rotates each week',
      );
    }

    const frequencyChanged =
      frequency !== undefined && JSON.stringify(frequency) !== JSON.stringify(task.frequency);
    const startDateChanged = scheduled.startDate !== task.startDate;

    if (
      !shouldReanchor({
        frequencyChanged: frequencyChanged || modeChanged,
        rotationSent: false,
        startDateChanged,
      })
    ) {
      return { assigneeIds: undefined, rotation: undefined };
    }

    // The person who has the new anchor date under the OLD settings stays next (a frequency edit never swaps people).
    const { anchorDate } = anchorFor({ clock: input.clock, startPosition: 0, task: scheduled });
    const start =
      currentStart({ ...task, rotation: stored }, anchorDate) ??
      stored.memberIds[stored.anchorPosition];
    const anchorPosition = Math.max(0, stored.memberIds.indexOf(start));

    return {
      assigneeIds: undefined,
      rotation: { anchorDate, anchorPosition, memberIds: stored.memberIds, unit: stored.unit },
    };
  }
}
