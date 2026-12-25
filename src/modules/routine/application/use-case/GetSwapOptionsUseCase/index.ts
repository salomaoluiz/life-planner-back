import { ForbiddenException, Inject } from '@nestjs/common';

import { SwapOptionsInput, SwapOptionsSchema } from '@routine/application/dto/Swap';
import { attachFloating } from '@routine/application/service/FloatingTasks';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { rotationOf } from '@routine/application/service/SwapOccurrence';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  OccurrenceStateValue,
  RoutineErrorCode,
  RoutineFrequencyKind,
  SWAP_OPTIONS_MAX,
  SWAP_REQUEST_DAYS_AHEAD,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { onlyOpenDate } from '@routine/domain/service/FloatingSchedule';
import { addDays } from '@routine/domain/service/LocalDay';
import { markScope } from '@routine/domain/service/MarkScope';
import { hasOwner, ownerKey, ownerOn } from '@routine/domain/service/OccurrenceOwner';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { dueDatesBetween } from '@routine/domain/service/RoutineSchedule';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface SwapOption {
  dueDate: string;
  routineId: string;
  routineName: string;
  taskId: string;
  taskName: string;
  time: TaskTimeOfDay;
  weight: number;
}

function holdsOccurrence(
  requests: RoutineSwapRequestEntity[],
  taskId: string,
  dueDate: string,
  now: Date,
): boolean {
  return requests.some(
    (request) =>
      effectiveStatus(request, now) === 'OPEN' &&
      ((request.taskId === taskId && request.dueDate === dueDate) ||
        (request.swapTaskId === taskId && request.swapDueDate === dueDate)),
  );
}

// Spec 177 FR 8, 21: the target's requestable occurrences in `[today, today + 14]`, from four reads (family tasks, overrides,
// marks, open requests); everything else is pure.
export class GetSwapOptionsUseCase implements UseCaseWithParams<SwapOptionsInput, SwapOption[]> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: SwapOptionsInput): Promise<SwapOption[]> {
    const input = validate(SwapOptionsSchema, params);
    const { clock, familyId, targetUserId, userId } = input;

    return withRoutineErrors(async () => {
      if (
        !input.accessibleOwners.some(
          (access) => access.owner === OwnerType.FAMILY && access.ownerId === familyId,
        )
      ) {
        throw new ForbiddenException();
      }

      const memberIds = await input.loadMemberIds(familyId);

      if (!memberIds.includes(userId)) {
        throw new ForbiddenException();
      }

      if (targetUserId === userId || !memberIds.includes(targetUserId)) {
        throw new RoutineError(RoutineErrorCode.SWAP_TARGET_INVALID, 'The target is not a member');
      }

      const now = input.now ?? new Date();
      const last = addDays(clock.today, SWAP_REQUEST_DAYS_AHEAD);
      const candidates = (await this.marks.findFamilyTasks(familyId)).filter(
        (task) =>
          task.frequency.kind !== RoutineFrequencyKind.TIMES_PER_WEEK &&
          hasOwner(task, rotationOf(task)),
      );
      const taskIds = candidates.map((task) => task.id);
      const overrides = new Map<string, RoutineTurnOverride>(
        (await this.swaps.findOverridesBetween(taskIds, clock.today, last)).map((override) => [
          ownerKey(override.taskId, override.dueDate),
          override,
        ]),
      );
      const marks = await this.marks.findMarks({
        floatingTaskIds: markScope(candidates).floatingTaskIds,
        from: clock.today,
        onceTaskIds: [],
        taskIds,
        to: last,
      });
      const marked = new Set(marks.map((mark) => ownerKey(mark.taskId, mark.dueDate)));
      const tasks = attachFloating(candidates, marks);
      const { requests } = await this.swaps.findRequestsForFamilies({
        familyIds: [familyId],
        since: now,
        userId: targetUserId,
      });
      const options: SwapOption[] = [];

      for (const task of tasks) {
        // Spec 185: a task counting from the last time done can only change hands on its open occurrence.
        for (const dueDate of onlyOpenDate(task, dueDatesBetween(task, clock.today, last))) {
          if (
            ownerOn(task, rotationOf(task), overrides, dueDate) !== targetUserId ||
            marked.has(ownerKey(task.id, dueDate)) ||
            occurrenceState({ clock, dueDate, mark: null, task }) !==
              OccurrenceStateValue.PENDING ||
            holdsOccurrence(requests, task.id, dueDate, now)
          ) {
            continue;
          }

          options.push({
            dueDate,
            routineId: task.routine.id,
            routineName: task.routine.name,
            taskId: task.id,
            taskName: task.name,
            time: task.time,
            weight: task.weight,
          });
        }
      }

      return options
        .sort(
          (a, b) =>
            a.dueDate.localeCompare(b.dueDate) ||
            nameKey(a.taskName).localeCompare(nameKey(b.taskName)) ||
            a.taskId.localeCompare(b.taskId),
        )
        .slice(0, SWAP_OPTIONS_MAX);
    });
  }
}
