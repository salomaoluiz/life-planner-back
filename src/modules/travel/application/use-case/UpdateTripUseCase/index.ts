import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';
import { UpdateTripInput, UpdateTripSchema } from '@travel/application/dto/Trip';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  toTripView,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { buildTripWrite } from '@travel/application/service/TripWrite';
import { hasOwnerAccess, OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripView } from '@travel/domain/entity/TripEntity';
import { ITripRepository } from '@travel/domain/repository';
import { statusChanged } from '@travel/domain/service/TripRules';

// Spec 143 FR 4-6, 9, 18 and section 4: any subset of the trip fields; the destinations and travelers replace in full;
// a personal trip may move to a family the caller belongs to, a family trip never moves.
export class UpdateTripUseCase implements UseCaseWithParams<UpdateTripInput, TripView> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: UpdateTripInput): Promise<TripView> {
    const input = validate(UpdateTripSchema, params);
    const current = await loadReadableTrip(this.trips, input.accessibleOwners, input.id);

    ensureOwnerWritable(input.accessibleOwners, current);

    const owner = this.targetOwner(input, current);
    const write = buildTripWrite({
      base: current,
      fields: { ...input, travelers: input.travelers },
      memberIds: input.memberUserIds,
      owner,
    });
    const moved = owner.owner !== current.owner || owner.ownerId !== current.ownerId;
    const trip = await this.trips.update(
      input.id,
      write,
      statusChanged(current, write.status),
      moved ? (input.keepBudgetCategoryIds ?? []) : undefined,
    );

    return toTripView(trip, input.accessibleOwners, input.today);
  }

  private targetOwner(
    input: { accessibleOwners: OwnerAccess[]; ownerId?: string; ownerType?: OwnerType },
    current: { owner: OwnerType; ownerId: string },
  ) {
    const target = {
      owner: input.ownerType ?? current.owner,
      ownerId: input.ownerId ?? current.ownerId,
    };

    if (target.owner === current.owner && target.ownerId === current.ownerId) {
      return target;
    }
    if (current.owner !== OwnerType.USER || target.owner !== OwnerType.FAMILY) {
      throw tripRefusal(
        'TRIP_OWNER_CHANGE_NOT_ALLOWED',
        'Only a personal trip can move, and only to a family',
      );
    }
    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(input.accessibleOwners, target);

    return target;
  }
}
