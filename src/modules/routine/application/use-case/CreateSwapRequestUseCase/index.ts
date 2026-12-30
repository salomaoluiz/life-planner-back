import { Inject, NotFoundException } from '@nestjs/common';

import { CreateSwapRequestInput, CreateSwapRequestSchema } from '@routine/application/dto/Swap';
import {
  assertRoutineWritable,
  routineRefusal,
  withRoutineErrors,
} from '@routine/application/service/RoutineAccess';
import {
  assertFactsRequestable,
  loadReadable,
  OccurrenceFacts,
  readFacts,
} from '@routine/application/service/SwapOccurrence';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineErrorCode, RoutineSwapKind, SwapNotAllowedReason } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, IRoutineSwapRepository } from '@routine/domain/repository';
import { earliest, expiresAt } from '@routine/domain/service/SwapExpiry';
import { normalizeMessage } from '@routine/domain/service/SwapRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

function counterpartInvalid(reason: SwapNotAllowedReason): RoutineError {
  return new RoutineError(
    RoutineErrorCode.SWAP_COUNTERPART_INVALID,
    `Invalid counterpart: ${reason}`,
    {
      reason,
    },
  );
}

// Spec 177 FR 2, 7-10: a request to take (PASS) or swap (SWAP) one occurrence, written under the lock of both tasks.
export class CreateSwapRequestUseCase implements UseCaseWithParams<
  CreateSwapRequestInput,
  RoutineSwapRequestEntity
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: CreateSwapRequestInput): Promise<RoutineSwapRequestEntity> {
    const input = validate(CreateSwapRequestSchema, params);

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

      const familyId = routine.ownerId;
      const kind = input.kind as RoutineSwapKind;
      const target = input.targetUserId ?? null;
      const memberIds = await input.loadMemberIds(familyId);

      this.assertTarget({ kind, memberIds, requesterId: input.userId, target });

      const message = normalizeMessage(input.message);
      const swapTaskId = input.swapTaskId ?? null;
      const swapDueDate = input.swapDueDate ?? null;
      const now = input.now ?? new Date();

      return this.swaps.withTasksLock(
        swapTaskId === null ? [task.id] : [task.id, swapTaskId],
        async (tx) => {
          await tx.expireDue(swapTaskId === null ? [task.id] : [task.id, swapTaskId], now);

          const main = await readFacts(this.marks, tx, {
            clock: input.clock,
            dueDate: input.dueDate,
            taskId: task.id,
          });

          if (main === null) {
            throw new NotFoundException();
          }

          assertFactsRequestable(main, {
            openRequestOnOccurrence: (await tx.openRequestsOn(task.id, input.dueDate)).length > 0,
            requesterId: input.userId,
            today: input.clock.today,
          });

          if (!main.due) {
            throw routineRefusal(
              RoutineErrorCode.MARK_DATE_NOT_DUE,
              'The task is not due that day',
            );
          }

          const mainExpires = expiresAt({
            dueDate: input.dueDate,
            time: main.task.time,
            timeZone: input.timeZone,
          });
          let expires = mainExpires;

          if (kind === RoutineSwapKind.SWAP && swapTaskId !== null && swapDueDate !== null) {
            const counterpart = await this.counterpart(tx, input, {
              familyId,
              swapDueDate,
              swapTaskId,
              target: target as string,
            });

            expires = earliest(
              mainExpires,
              expiresAt({
                dueDate: swapDueDate,
                time: counterpart.task.time,
                timeZone: input.timeZone,
              }),
            );
          }

          return tx.insertRequest({
            dueDate: input.dueDate,
            expiresAt: expires,
            familyId,
            kind,
            message,
            requesterId: input.userId,
            swapDueDate: kind === RoutineSwapKind.SWAP ? swapDueDate : null,
            swapTaskId: kind === RoutineSwapKind.SWAP ? swapTaskId : null,
            targetUserId: target,
            taskId: task.id,
          });
        },
      );
    });
  }

  // FR 8: a PASS is to one member or to the family; a SWAP is always with one member who is not the requester.
  private assertTarget(input: {
    kind: RoutineSwapKind;
    memberIds: string[];
    requesterId: string;
    target: null | string;
  }): void {
    const { kind, memberIds, requesterId, target } = input;

    if (target === null) {
      if (kind === RoutineSwapKind.SWAP) {
        throw new RoutineError(RoutineErrorCode.SWAP_TARGET_REQUIRED, 'A swap needs a target');
      }

      return;
    }

    if (target === requesterId || !memberIds.includes(target)) {
      throw new RoutineError(RoutineErrorCode.SWAP_TARGET_INVALID, 'The target is not a member');
    }
  }

  // FR 8: an occurrence of a family task of the same family, owned by the target, that passes FR 2 with the target as owner.
  private async counterpart(
    tx: Parameters<Parameters<IRoutineSwapRepository['withTasksLock']>[1]>[0],
    input: { clock: { minutes: number; today: string }; dueDate: string; taskId: string },
    side: { familyId: string; swapDueDate: string; swapTaskId: string; target: string },
  ): Promise<OccurrenceFacts> {
    if (side.swapTaskId === input.taskId && side.swapDueDate === input.dueDate) {
      throw counterpartInvalid(SwapNotAllowedReason.NOT_OWNER);
    }

    const facts = await readFacts(this.marks, tx, {
      clock: input.clock,
      dueDate: side.swapDueDate,
      taskId: side.swapTaskId,
    });

    if (
      facts === null ||
      facts.routine.owner !== OwnerType.FAMILY ||
      facts.routine.ownerId !== side.familyId ||
      facts.task.archivedAt !== null ||
      facts.routine.archivedAt !== null
    ) {
      throw counterpartInvalid(SwapNotAllowedReason.NOT_FAMILY);
    }

    if (!facts.due) {
      throw counterpartInvalid(SwapNotAllowedReason.OUT_OF_RANGE);
    }

    try {
      assertFactsRequestable(facts, {
        openRequestOnOccurrence:
          (await tx.openRequestsOn(side.swapTaskId, side.swapDueDate)).length > 0,
        requesterId: side.target,
        today: input.clock.today,
      });
    } catch (error) {
      if (error instanceof RoutineError && error.code === RoutineErrorCode.SWAP_NOT_ALLOWED) {
        throw counterpartInvalid(error.details?.reason as SwapNotAllowedReason);
      }

      throw error;
    }

    return facts;
  }
}
