import { ForbiddenException, Inject, NotFoundException } from '@nestjs/common';

import { ResolveRedemptionInput, ResolveRedemptionSchema } from '@routine/application/dto/Points';
import { assertFamilyWritable } from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineRedemptionEntity } from '@routine/domain/entity/RoutineRedemptionEntity';
import { RoutineErrorCode, RoutineRedemptionStatus } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { canCancel } from '@routine/domain/service/RedemptionRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 189 FR 15-16: only the requester cancels, only an open request (409 otherwise), even in a family of one member and while
// points are off (it only gives the reserved points back).
export class CancelRedemptionUseCase implements UseCaseWithParams<
  ResolveRedemptionInput,
  RoutineRedemptionEntity
> {
  constructor(
    @Inject('IRoutinePointsRepository') private readonly points: IRoutinePointsRepository,
  ) {}

  async execute(params: ResolveRedemptionInput): Promise<RoutineRedemptionEntity> {
    const input = validate(ResolveRedemptionSchema, params);

    return withRoutineErrors(async () => {
      const known = await this.points.findRedemption(input.id);
      const family = { owner: OwnerType.FAMILY, ownerId: known?.familyId ?? '' };

      if (!known || !hasOwnerAccess(input.accessibleOwners, family)) {
        throw new NotFoundException();
      }

      assertFamilyWritable(input.accessibleOwners, known.familyId);

      return this.points.withLock(known.familyId, async (tx) => {
        const redemption = await tx.findRedemption(input.id);

        if (redemption === null) {
          throw new NotFoundException();
        }

        const decision = canCancel(redemption, input.userId);

        if (decision === 'NOT_REQUESTER') {
          throw new ForbiddenException();
        }

        if (decision === 'NOT_OPEN') {
          throw new RoutineError(RoutineErrorCode.REDEMPTION_NOT_OPEN, 'The request is not open');
        }

        return tx.resolveRedemption(redemption.id, {
          refuseReason: null,
          resolution: null,
          resolvedAt: input.now ?? new Date(),
          resolvedById: input.userId,
          resolvedByName: input.resolverName ?? redemption.requestedByName,
          status: RoutineRedemptionStatus.CANCELLED,
        });
      });
    });
  }
}
