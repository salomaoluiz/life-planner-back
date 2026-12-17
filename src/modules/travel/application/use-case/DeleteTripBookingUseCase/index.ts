import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { DeleteTripBookingInput, DeleteTripBookingSchema } from '@travel/application/dto/Booking';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { DeletedFiles } from '@travel/domain/entity/TripBookingAttachmentEntity';
import { ITripBookingRepository, ITripRepository } from '@travel/domain/repository';

// Spec 151 FR 8: the booking and its itinerary items go away (FK cascade); the linked payments stay in the trip
// without a booking (FK set null).
export class DeleteTripBookingUseCase implements UseCaseWithParams<
  DeleteTripBookingInput,
  DeletedFiles
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
  ) {}

  async execute(params: DeleteTripBookingInput): Promise<DeletedFiles> {
    const input = validate(DeleteTripBookingSchema, params);
    const booking = await this.bookings.findById(input.id);

    if (!booking) {
      throw new NotFoundException();
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, booking.tripId),
    );

    ensureOwnerWritable(input.accessibleOwners, trip);
    // Spec 152 FR 18: the caller deletes these files after the commit.
    return { storageKeys: (await this.bookings.delete(booking.id)) ?? [] };
  }
}
