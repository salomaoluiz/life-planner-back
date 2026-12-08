import { ForbiddenException, Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';
import { UpdateTripInput, UpdateTripSchema } from '@travel/application/dto/Trip';
import { syncBookingItinerary } from '@travel/application/service/BookingItinerarySync';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  toTripView,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { buildTripWrite } from '@travel/application/service/TripWrite';
import { hasOwnerAccess, OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity, TripView } from '@travel/domain/entity/TripEntity';
import {
  ITripBookingRepository,
  ITripItineraryRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { shiftDelta } from '@travel/domain/service/ItineraryDays';
import { statusChanged } from '@travel/domain/service/TripRules';

// Spec 143 FR 4-6, 9, 18 and section 4: any subset of the trip fields; the destinations and travelers replace in full;
// a personal trip may move to a family the caller belongs to, a family trip never moves.
export class UpdateTripUseCase implements UseCaseWithParams<UpdateTripInput, TripView> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
  ) {}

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
    const shift = input.shiftItinerary ? shiftDelta(current, write) : undefined;

    if (shift === null) {
      throw tripRefusal(
        'ITINERARY_SHIFT_INVALID',
        'The itinerary only moves when the trip keeps its length',
      );
    }

    const moved = owner.owner !== current.owner || owner.ownerId !== current.ownerId;
    const update = async (): Promise<TripEntity> =>
      this.trips.update(
        input.id,
        shift ? { ...write, shiftItineraryDays: shift } : write,
        statusChanged(current, write.status),
        moved ? (input.keepBudgetCategoryIds ?? []) : undefined,
      );
    const datesChanged = write.startDate !== current.startDate || write.endDate !== current.endDate;
    // Spec 151 FR 17: booking items follow the booking dates, so a date change runs the sync in the same transaction.
    const trip = datesChanged
      ? await this.itinerary.withTripLock(current.id, async () => {
          const updated = await update();

          await syncBookingItinerary(
            { bookings: this.bookings, itinerary: this.itinerary },
            updated,
            null,
          );

          return updated;
        })
      : await update();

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
