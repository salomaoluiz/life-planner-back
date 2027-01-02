import { Inject, NotFoundException } from '@nestjs/common';

import { ResolveRedemptionInput, ResolveRedemptionSchema } from '@routine/application/dto/Points';
import {
  assertFamilyWritable,
  assertPointsEnabled,
  normalizeText,
} from '@routine/application/service/PointsAccess';
import { withRoutineErrors } from '@routine/application/service/RoutineAccess';
import { hasOwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineRedemptionEntity } from '@routine/domain/entity/RoutineRedemptionEntity';
import { RoutineErrorCode, RoutineRedemptionStatus } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { IRoutinePointsRepository } from '@routine/domain/repository';
import { canConfirm } from '@routine/domain/service/RedemptionRules';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';

// Spec 189 FR 15: another accepted member answers an open request (REFUSED). The requester never answers their own
// (403 NOT_ALLOWED_OWN_REQUEST) and only a REQUESTED row changes (409 REDEMPTION_NOT_OPEN). Answers need the switch on.
export class RefuseRedemptionUseCase implements UseCaseWithParams<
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

      const reason = normalizeText(input.reason);

      return this.points.withLock(known.familyId, async (tx) => {
        assertPointsEnabled(await tx.getSettings());

        const redemption = await tx.findRedemption(input.id);

        if (redemption === null) {
          throw new NotFoundException();
        }

        const decision = canConfirm(redemption, input.userId);

        if (decision === 'NOT_OPEN') {
          throw new RoutineError(RoutineErrorCode.REDEMPTION_NOT_OPEN, 'The request is not open');
        }

        if (decision === 'OWN_REQUEST') {
          throw new RoutineError(
            RoutineErrorCode.NOT_ALLOWED_OWN_REQUEST,
            'You cannot answer your own request',
          );
        }

        return tx.resolveRedemption(redemption.id, {
          refuseReason: reason,
          resolution: null,
          resolvedAt: input.now ?? new Date(),
          resolvedById: input.userId,
          resolvedByName: input.resolverName ?? '',
          status: RoutineRedemptionStatus.REFUSED,
        });
      });
    });
  }
}
