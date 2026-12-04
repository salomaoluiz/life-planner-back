import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { CreateTripInput, CreateTripSchema } from '@travel/application/dto/Trip';
import { ensureOwnerWritable, toTripView } from '@travel/application/service/TripAccess';
import { buildTripWrite } from '@travel/application/service/TripWrite';
import { hasOwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripView } from '@travel/domain/entity/TripEntity';
import { ITripRepository } from '@travel/domain/repository';

// Spec 143 FR 1-6, 10-15: a trip of the caller or of a family they belong to, with its destinations and travelers.
export class CreateTripUseCase implements UseCaseWithParams<CreateTripInput, TripView> {
  constructor(@Inject('ITripRepository') private readonly trips: ITripRepository) {}

  async execute(params: CreateTripInput): Promise<TripView> {
    const input = validate(CreateTripSchema, params);
    const owner = { owner: input.ownerType, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, owner)) {
      throw new ForbiddenException('You cannot write to this owner');
    }

    ensureOwnerWritable(input.accessibleOwners, owner);

    const write = buildTripWrite({ fields: input, memberIds: input.memberUserIds, owner });
    const trip = await this.trips.create(write, input.userId);

    return toTripView(trip, input.accessibleOwners, input.today);
  }
}
