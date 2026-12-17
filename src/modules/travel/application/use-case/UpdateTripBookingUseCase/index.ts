import { BadRequestException, Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { UpdateTripBookingInput, UpdateTripBookingSchema } from '@travel/application/dto/Booking';
import { syncBookingItinerary } from '@travel/application/service/BookingItinerarySync';
import { buildBookingWrite } from '@travel/application/service/BookingWrite';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import {
  ITripBookingRepository,
  ITripItineraryRepository,
  ITripRepository,
} from '@travel/domain/repository';

// Spec 151 FR 1, 6, 7: any subset of the fields (`null` clears); the type never changes; status changes (cancel,
// reactivate) and date changes re-sync the itinerary.
export class UpdateTripBookingUseCase implements UseCaseWithParams<
  UpdateTripBookingInput,
  TripBookingEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
  ) {}

  async execute(params: UpdateTripBookingInput): Promise<TripBookingEntity> {
    const input = validate(UpdateTripBookingSchema, params);
    const current = await this.bookings.findById(input.id);

    if (!current) {
      throw new NotFoundException();
    }
    if (input.kind !== undefined && input.kind !== current.kind) {
      throw new BadRequestException('The type of a booking cannot change');
    }

    const loaded = await loadReadableTrip(this.trips, input.accessibleOwners, current.tripId);

    ensureOwnerWritable(input.accessibleOwners, loaded);
    const trip = requirePlanned(loaded);

    const write = buildBookingWrite(current.kind, current, input, trip);

    return this.itinerary.withTripLock(trip.id, async () => {
      const saved = await this.bookings.save(current.id, write);

      await syncBookingItinerary(
        { bookings: this.bookings, itinerary: this.itinerary },
        trip,
        null,
      );

      return saved;
    });
  }
}
