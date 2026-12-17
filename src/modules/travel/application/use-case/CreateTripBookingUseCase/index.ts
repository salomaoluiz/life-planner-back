import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { CreateTripBookingInput, CreateTripBookingSchema } from '@travel/application/dto/Booking';
import { syncBookingItinerary } from '@travel/application/service/BookingItinerarySync';
import { buildBookingWrite } from '@travel/application/service/BookingWrite';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
  tripRefusal,
} from '@travel/application/service/TripAccess';
import { TripBookingEntity } from '@travel/domain/entity/TripBookingEntity';
import {
  ITripBookingRepository,
  ITripItineraryRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { isBookingTripFull } from '@travel/domain/service/BookingRules';

// Spec 151 FR 1-10, 17: any trip status while the trip is writable, up to 200 per trip; the booking and its itinerary
// items are written under the lock of the trip.
export class CreateTripBookingUseCase implements UseCaseWithParams<
  CreateTripBookingInput,
  TripBookingEntity
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
    @Inject('ITripItineraryRepository') private readonly itinerary: ITripItineraryRepository,
  ) {}

  async execute(params: CreateTripBookingInput): Promise<TripBookingEntity> {
    const input = validate(CreateTripBookingSchema, params);
    const loaded = await loadReadableTrip(this.trips, input.accessibleOwners, input.tripId);

    ensureOwnerWritable(input.accessibleOwners, loaded);
    const trip = requirePlanned(loaded);

    const write = buildBookingWrite(input.kind, null, input, trip);

    return this.itinerary.withTripLock(trip.id, async () => {
      if (isBookingTripFull(await this.bookings.countByTrip(trip.id))) {
        throw tripRefusal('BOOKING_TRIP_LIMIT', 'A trip holds up to 200 bookings');
      }

      const created = await this.bookings.create(trip.id, write, input.userId);

      await syncBookingItinerary(
        { bookings: this.bookings, itinerary: this.itinerary },
        trip,
        input.userId,
      );

      return created;
    });
  }
}
