import { Inject, NotFoundException } from '@nestjs/common';

import { ResolveSwapInput, ResolveSwapSchema } from '@routine/application/dto/Swap';
import { ensureOwnerWritable, withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineSwapRequestEntity } from '@routine/domain/entity/RoutineSwapRequestEntity';
import { RoutineErrorCode, RoutineSwapStatus } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutineSwapRepository } from '@routine/domain/repository';
import { effectiveStatus } from '@routine/domain/service/SwapExpiry';
import { nobodyLeft } from '@routine/domain/service/SwapView';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

export interface RefuseSwapResult {
  // True when only the dismissal of an open request was stored (the request stays OPEN; nobody is told).
  dismissedOnly: boolean;
  item: RoutineSwapRequestEntity;
  nobodyLeft: boolean;
}

// Spec 177 FR 13: a personal request becomes REFUSED; an open one is only hidden for the member (a dismissal), never refused as a whole.
export class RefuseSwapRequestUseCase implements UseCaseWithParams<
  ResolveSwapInput,
  RefuseSwapResult
> {
  constructor(@Inject('IRoutineSwapRepository') private readonly swaps: IRoutineSwapRepository) {}

  async execute(params: ResolveSwapInput): Promise<RefuseSwapResult> {
    const input = validate(ResolveSwapSchema, params);

    return withRoutineErrors(async () => {
      const known = await this.swaps.findRequest(input.id);
      const family = { owner: OwnerType.FAMILY, ownerId: known?.familyId ?? '' };

      if (!known || !hasOwnerAccess(input.accessibleOwners, family)) {
        throw new NotFoundException();
      }

      ensureOwnerWritable(input.accessibleOwners, family);

      const memberIds = await input.loadMemberIds(known.familyId);
      const now = input.now ?? new Date();
      const taskIds = known.swapTaskId === null ? [known.taskId] : [known.taskId, known.swapTaskId];

      return this.swaps.withTasksLock(taskIds, async (tx) => {
        const request = await tx.findRequest(input.id);

        if (request === null) {
          throw new NotFoundException();
        }

        const allowed =
          request.requesterId !== null &&
          request.requesterId !== input.userId &&
          (request.targetUserId === null
            ? memberIds.includes(input.userId)
            : request.targetUserId === input.userId);

        if (!allowed) {
          throw new NotFoundException();
        }

        const status = effectiveStatus(request, now);

        if (status !== RoutineSwapStatus.OPEN) {
          if (status === RoutineSwapStatus.EXPIRED && request.status === RoutineSwapStatus.OPEN) {
            await tx.expireDue([request.taskId], now);
          }

          throw new RoutineError(
            RoutineErrorCode.SWAP_REQUEST_NOT_OPEN,
            'The request is not open',
            {
              status,
            },
          );
        }

        if (request.targetUserId !== null) {
          const item = await tx.resolveRequest(request.id, {
            resolution: null,
            resolvedAt: now,
            resolvedById: input.userId,
            status: RoutineSwapStatus.REFUSED,
          });

          return { dismissedOnly: false, item, nobodyLeft: false };
        }

        let dismissedBy = await tx.dismissals(request.id);

        if (!dismissedBy.includes(input.userId)) {
          await tx.addDismissal(request.id, input.userId);
          dismissedBy = [...dismissedBy, input.userId];
        }

        return {
          dismissedOnly: true,
          item: request,
          nobodyLeft: nobodyLeft(request, { dismissedBy, memberIds }),
        };
      });
    });
  }
}
