import { ConflictException, Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  ReorderAttachmentsInput,
  ReorderAttachmentsSchema,
} from '@travel/application/dto/Attachment';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import {
  ITripBookingAttachmentRepository,
  ITripBookingRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { isCompleteOrder } from '@travel/domain/service/AttachmentOrder';

// Spec 152 FR 20: exactly the booking's ids, else 409 so the app refetches.
export class ReorderBookingAttachmentsUseCase implements UseCaseWithParams<
  ReorderAttachmentsInput,
  void
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
  ) {}

  async execute(params: ReorderAttachmentsInput): Promise<void> {
    const input = validate(ReorderAttachmentsSchema, params);
    const booking = await this.bookings.findById(input.bookingId);

    if (!booking) {
      throw new NotFoundException();
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, booking.tripId),
    );

    ensureOwnerWritable(input.accessibleOwners, trip);

    const current = await this.attachments.listByBooking(booking.id);

    if (
      !isCompleteOrder(
        current.map((item) => item.id),
        input.ids,
      )
    ) {
      throw new ConflictException({
        code: 'ATTACHMENT_ORDER_STALE',
        message: 'The attachments changed; reload and try again',
        statusCode: 409,
      });
    }

    await this.attachments.reorder(booking.id, input.ids);
  }
}
