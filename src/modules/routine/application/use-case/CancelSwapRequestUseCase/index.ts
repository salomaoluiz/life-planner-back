import { Inject, NotFoundException } from '@nestjs/common';

import { ResolveSwapInput, ResolveSwapSchema } from '@routine/application/dto/Swap';
import { ensureOwnerWritable, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineErrorCode, RoutineSwapResolution, RoutineSwapStatus } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineSwapRepository } from '@routine/domain/repository';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 177 FR 14: only the requester cancels, and only while the request is OPEN (after acceptance going back is a direct change).
export class CancelSwapRequestUseCase implements UseCaseWithParams<
  ResolveSwapInput,
  RoutineSwapRequestEntity
> {
  constructor(@Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository) {}

  async execute(params: ResolveSwapInput): Promise<RoutineSwapRequestEntity> {
    const input = validate(ResolveSwapSchema, params);

    return withRoutineErrors(async () => {
      const known = await this.swaps.findRequest(input.id);
      const family = { owner: OwnerType.FAMILY, ownerId: known?.familyId ?? '' };

      if (
        !known ||
        known.requesterId !== input.userId ||
        !hasOwnerAccess(input.accessibleOwners, family)
      ) {
        throw new NotFoundException();
      }

      ensureOwnerWritable(input.accessibleOwners, family);

      const now = input.now ?? new Date();
      const taskIds = known.swapTaskId === null ? [known.taskId] : [known.taskId, known.swapTaskId];

      return this.swaps.withTasksLock(taskIds, async (tx) => {
        const request = await tx.findRequest(input.id);

        if (request === null || request.requesterId !== input.userId) {
          throw new NotFoundException();
        }

        const status = effectiveStatus(request, now);

        if (status !== RoutineSwapStatus.OPEN) {
          throw new RoutineError(
            RoutineErrorCode.SWAP_REQUEST_NOT_OPEN,
            'The request is not open',
            {
              status,
            },
          );
        }

        return tx.resolveRequest(request.id, {
          resolution: RoutineSwapResolution.BY_REQUESTER,
          resolvedAt: now,
          resolvedById: input.userId,
          status: RoutineSwapStatus.CANCELLED,
        });
      });
    });
  }
}
