import { Inject, NotFoundException } from '@nestjs/common';

import { ResolveSwapInput, ResolveSwapSchema } from '@routine/application/dto/Swap';
import { ensureOwnerWritable, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import {
  assertFactsRequestable,
  OccurrenceFacts,
  readFacts,
  stale,
  writeOwner,
} from '@routine/application/service/SwapOccurrence';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineTurnOverride } from '@routine/domain/entity/RoutineTurnOverride';
import {
  RoutineErrorCode,
  RoutineSwapKind,
  RoutineSwapStatus,
  RoutineTurnOverrideSource,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineMarkRepository, IRoutineSwapRepository, SwapTx } from '@routine/domain/repository';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface AcceptSwapResult {
  item: RoutineSwapRequestEntity;
  // The rows written (an override equal to the computed owner is deleted instead and is not listed).
  overrides: RoutineTurnOverride[];
  // Everybody in the family, for the "taken by" notice of an open request.
  memberIds: string[];
}

// Spec 177 FR 12: under the locks of both tasks (id order) check the request, then write the override(s) and close it.
export class AcceptSwapRequestUseCase implements UseCaseWithParams<
  ResolveSwapInput,
  AcceptSwapResult
> {
  constructor(
    @Inject('IRoutineMarkRepository') private readonly marks: IRoutineMarkRepository,
    @Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository,
  ) {}

  async execute(params: ResolveSwapInput): Promise<AcceptSwapResult> {
    const input = validate(ResolveSwapSchema, params);

    return withRoutineErrors(async () => {
      const known = await this.swaps.findRequest(input.id);

      if (
        !known ||
        !hasOwnerAccess(input.accessibleOwners, {
          owner: OwnerType.FAMILY,
          ownerId: known.familyId,
        })
      ) {
        throw new NotFoundException();
      }

      ensureOwnerWritable(input.accessibleOwners, {
        owner: OwnerType.FAMILY,
        ownerId: known.familyId,
      });

      const memberIds = await input.loadMemberIds(known.familyId);
      const now = input.now ?? new Date();
      const taskIds = known.swapTaskId === null ? [known.taskId] : [known.taskId, known.swapTaskId];

      return this.swaps.withTasksLock(taskIds, async (tx) => {
        const request = await tx.findRequest(input.id);

        if (request === null) {
          throw new NotFoundException();
        }

        await this.assertOpen(tx, request, now);
        await this.assertAllowed(tx, request, { memberIds, userId: input.userId });

        const requesterId = request.requesterId as string;
        const main = await this.facts(tx, input, request.taskId, request.dueDate);
        const overrides: RoutineTurnOverride[] = [];

        stale(() =>
          assertFactsRequestable(main, {
            openRequestOnOccurrence: false,
            requesterId,
            today: input.clock.today,
          }),
        );

        let counterpart: null | OccurrenceFacts = null;

        if (request.kind === RoutineSwapKind.SWAP) {
          counterpart = await this.facts(
            tx,
            input,
            request.swapTaskId as string,
            request.swapDueDate as string,
          );
          stale(() =>
            assertFactsRequestable(counterpart as OccurrenceFacts, {
              openRequestOnOccurrence: false,
              requesterId: input.userId,
              today: input.clock.today,
            }),
          );
        }

        const changedAt = now;
        const mainOverride = await writeOwner(tx, {
          changedAt,
          changedById: input.userId,
          dueDate: request.dueDate,
          newOwner: input.userId,
          previousOwner: requesterId,
          reason: null,
          requestId: request.id,
          source: RoutineTurnOverrideSource.REQUEST,
          task: main.task,
        });

        if (mainOverride) {
          overrides.push(mainOverride);
        }

        if (counterpart !== null) {
          const sideOverride = await writeOwner(tx, {
            changedAt,
            changedById: input.userId,
            dueDate: request.swapDueDate as string,
            newOwner: requesterId,
            previousOwner: input.userId,
            reason: null,
            requestId: request.id,
            source: RoutineTurnOverrideSource.REQUEST,
            task: counterpart.task,
          });

          if (sideOverride) {
            overrides.push(sideOverride);
          }
        }

        const item = await tx.resolveRequest(request.id, {
          resolution: null,
          resolvedAt: now,
          resolvedById: input.userId,
          status: RoutineSwapStatus.ACCEPTED,
        });

        return { item, memberIds, overrides };
      });
    });
  }

  // FR 12: OPEN and not expired, else 409 with the status the caller sees.
  private async assertOpen(
    tx: SwapTx,
    request: RoutineSwapRequestEntity,
    now: Date,
  ): Promise<void> {
    const status = effectiveStatus(request, now);

    if (status === RoutineSwapStatus.EXPIRED && request.status === RoutineSwapStatus.OPEN) {
      await tx.expireDue([request.taskId], now);
    }

    if (status !== RoutineSwapStatus.OPEN) {
      throw new RoutineError(RoutineErrorCode.SWAP_REQUEST_NOT_OPEN, 'The request is not open', {
        status,
      });
    }
  }

  // Decision 5, 10: the target of a personal request, or any joined member but the requester of an open one who did not dismiss it.
  private async assertAllowed(
    tx: SwapTx,
    request: RoutineSwapRequestEntity,
    input: { memberIds: string[]; userId: string },
  ): Promise<void> {
    const { memberIds, userId } = input;
    const allowed =
      request.requesterId !== null &&
      request.requesterId !== userId &&
      (request.targetUserId === null
        ? memberIds.includes(userId) && !(await tx.dismissals(request.id)).includes(userId)
        : request.targetUserId === userId);

    if (!allowed) {
      throw new NotFoundException();
    }
  }

  private async facts(
    tx: SwapTx,
    input: { clock: { minutes: number; today: string } },
    taskId: string,
    dueDate: string,
  ): Promise<OccurrenceFacts> {
    const facts = await readFacts(this.marks, tx, { clock: input.clock, dueDate, taskId });

    if (facts === null) {
      throw new RoutineError(RoutineErrorCode.SWAP_REQUEST_STALE, 'The task is gone');
    }

    return facts;
  }
}
