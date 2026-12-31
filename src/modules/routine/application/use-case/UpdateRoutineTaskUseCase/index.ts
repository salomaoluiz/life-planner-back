import { Inject } from '@nestjs/common';

import { UpdateTaskInput, UpdateTaskSchema } from '@routine/application/dto/Routine';
import {
  assertRoutineWritable,
  loadReadableTask,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  ROUTINE_LIMITS,
  RoutineAssignmentMode,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineRotationUnit,
  RoutineSwapResolution,
} from '@routine/domain/enum';
import {
  IRoutineRepository,
  IRoutineSwapRepository,
  RoutineRotationWrite,
  RoutineTaskUpdate,
} from '@routine/domain/repository';
import {
  anchorFor,
  assertValid,
  currentStart,
  shouldReanchor,
} from '@routine/domain/service/RotationRules';
import {
  assertAssigneesForOwner,
  assertDates,
  assertWeight,
} from '@routine/domain/service/RoutineRules';
import { changesDueDates } from '@routine/domain/service/ScheduleChange';
import { overrideStillValid, ownershipChanged } from '@routine/domain/service/SwapCascade';
import { parseTaskFrequency, TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { parseTaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

type Input = ReturnType<typeof UpdateTaskSchema.parse>;

// Spec 173 FR 18: edit any subset (frequency, time and assignees replace in full), or archive / reactivate alone.
export class UpdateRoutineTaskUseCase implements UseCaseWithParams<
  UpdateTaskInput,
  RoutineTaskEntity
> {
  constructor(
    @Inject('IRoutineRepository') private readonly routines: IRoutineRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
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
  ): Promise<RoutineTaskUpdate> {
    const weight = assertWeight({
      current: task.weight,
      ownerType: routine.owner,
      weight: input.weight,
    });
    const frequency =
      input.frequency === undefined ? undefined : parseTaskFrequency(input.frequency);
    const time = input.time === undefined ? undefined : parseTaskTimeOfDay(input.time);
    const kind = (frequency ?? task.frequency).kind;
    // Going to ONCE drops the end date; the other kinds keep it unless the client sends one.
    const dropsEnd = kind === RoutineFrequencyKind.ONCE && task.endDate !== null;
    const endDate = input.endDate === undefined && dropsEnd ? null : input.endDate;
    const touchesDates =
      frequency !== undefined || input.startDate !== undefined || input.endDate !== undefined;

    if (touchesDates) {
      assertDates(
        input.startDate ?? task.startDate,
        endDate === undefined ? task.endDate : endDate,
        kind,
      );
    }

    const rotationChange = await this.rotationChange({
      endDate,
      frequency,
      input,
      kind,
      routine,
      task,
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

    // Spec 182 FR 26: a frequency or start date edit that moves the due dates restarts the history count today.
    const scheduleChanged = changesDueDates(task, {
      frequency: frequency ?? task.frequency,
      startDate: input.startDate ?? task.startDate,
    });

    return {
      assigneeIds,
      endDate,
      expectedAssigneeIds: input.expectedAssigneeIds,
      frequency,
      name: input.name,
      notes: input.notes,
      ...(rotationChange.rotation === undefined ? {} : { rotation: rotationChange.rotation }),
      ...(scheduleChanged ? { scheduleChangedOn: input.clock.today } : {}),
      startDate: input.startDate,
      time,
      weight,
    };
  }

  // Spec 175 FR 5-10 and decision 7: what the write does to the rotation and to the assignee rows.
  async execute(params: UpdateTaskInput): Promise<RoutineTaskEntity> {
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

      const updated = await this.routines.updateTask(
        task.id,
        await this.changes(task, routine, input),
      );

      if (routine.owner === OwnerType.FAMILY) {
        await this.afterEdit(task, updated, routine, input);
      }

      return updated;
    });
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
    endDate: null | string | undefined;
    frequency: TaskFrequency | undefined;
    input: Input;
    kind: RoutineFrequencyKind;
    routine: RoutineEntity;
    task: RoutineTaskEntity;
  }): Promise<{
    assigneeIds: 'plain' | string[] | undefined;
    rotation: null | RoutineRotationWrite | undefined;
  }> {
    const { endDate, frequency, input, kind, routine, task } = params;
    const stored = task.assignmentMode === RoutineAssignmentMode.ROTATION ? task.rotation : null;
    const scheduled = {
      endDate: endDate === undefined ? task.endDate : endDate,
      frequency: frequency ?? task.frequency,
      startDate: input.startDate ?? task.startDate,
    };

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
    const startDateChanged = input.startDate !== undefined && input.startDate !== task.startDate;

    if (!shouldReanchor({ frequencyChanged, rotationSent: false, startDateChanged })) {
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
