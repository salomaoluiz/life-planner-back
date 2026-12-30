import { Inject } from '@nestjs/common';

import { SetOwnerInput, SetOwnerSchema } from '@routine/application/dto/Swap';
import {
  assertRoutineWritable,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import {
  loadReadable,
  readFacts,
  rotationOf,
  writeOwner,
} from '@routine/application/service/SwapOccurrence';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineErrorCode,
  RoutineSwapResolution,
  RoutineSwapStatus,
  RoutineTurnOverrideSource,
  SwapNotAllowedReason,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { assertDirectChange, normalizeMessage } from '@routine/domain/service/SwapRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface SetOwnerResult {
  // False when the owner already was the one asked for (nothing was written).
  changed: boolean;
  familyId: string;
  // The row now stored; null = back to the computed owner.
  override: null | RoutineTurnOverride;
  // The owner before the change.
  previousUserId: null | string;
  // The OPEN requests this change superseded (as resolved).
  superseded: RoutineSwapRequestEntity[];
}

// Spec 177 FR 15: any member changes the owner of one occurrence at once; no acceptance. An OPEN request on it is superseded.
export class SetOccurrenceOwnerUseCase implements UseCaseWithParams<SetOwnerInput, SetOwnerResult> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: SetOwnerInput): Promise<SetOwnerResult> {
    const input = validate(SetOwnerSchema, params);

    return withRoutineErrors(async () => {
      const { routine, task } = await loadReadable(
        this.marks,
        input.accessibleOwners,
        input.taskId,
      );

      if (routine.owner !== OwnerType.FAMILY) {
        throw new RoutineError(RoutineErrorCode.SWAP_NOT_ALLOWED, 'Not a family routine', {
          reason: SwapNotAllowedReason.NOT_FAMILY,
        });
      }

      assertRoutineWritable(routine, input.accessibleOwners);

      if (task.archivedAt !== null) {
        throw routineRefusal(RoutineErrorCode.TASK_ARCHIVED, 'The task is archived');
      }

      const reason = normalizeMessage(input.reason);
      const memberIds = await input.loadMemberIds(routine.ownerId);

      if (!memberIds.includes(input.ownerUserId)) {
        throw new RoutineError(RoutineErrorCode.OWNER_NOT_MEMBER, 'The owner is not a member');
      }

      const now = input.now ?? new Date();

      return this.swaps.withTasksLock([task.id], async (tx) => {
        await tx.expireDue([task.id], now);

        const facts = await readFacts(this.marks, tx, {
          clock: input.clock,
          dueDate: input.dueDate,
          taskId: task.id,
        });

        if (facts === null) {
          throw new RoutineError(RoutineErrorCode.SWAP_REQUEST_STALE, 'The task is gone');
        }

        assertDirectChange({
          dueDate: input.dueDate,
          marked: facts.mark !== null,
          rotation: rotationOf(facts.task),
          routineIsFamily: true,
          state: facts.state,
          task: facts.task,
          today: input.clock.today,
        });

        if (!facts.due) {
          throw routineRefusal(RoutineErrorCode.MARK_DATE_NOT_DUE, 'The task is not due that day');
        }

        const previousUserId = facts.owner;

        if (previousUserId === input.ownerUserId) {
          return {
            changed: false,
            familyId: routine.ownerId,
            override: facts.override,
            previousUserId,
            superseded: [],
          };
        }

        const superseded: RoutineSwapRequestEntity[] = [];

        for (const request of await tx.openRequestsOn(task.id, input.dueDate)) {
          superseded.push(
            await tx.resolveRequest(request.id, {
              resolution: RoutineSwapResolution.SUPERSEDED,
              resolvedAt: now,
              resolvedById: input.userId,
              status: RoutineSwapStatus.CANCELLED,
            }),
          );
        }

        const override = await writeOwner(tx, {
          changedAt: now,
          changedById: input.userId,
          dueDate: input.dueDate,
          newOwner: input.ownerUserId,
          previousOwner: previousUserId,
          reason,
          requestId: null,
          source: RoutineTurnOverrideSource.DIRECT,
          task: facts.task,
        });

        return { changed: true, familyId: routine.ownerId, override, previousUserId, superseded };
      });
    });
  }
}
