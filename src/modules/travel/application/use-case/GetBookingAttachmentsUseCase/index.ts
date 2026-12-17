import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { EnvService } from '@shared/infra/env/env.service';
import { IFileTokenSigner } from '@shared/infra/file-token/types';
import { validate } from '@shared/infra/validation';
import {
  GetBookingAttachmentsInput,
  GetBookingAttachmentsSchema,
} from '@travel/application/dto/Attachment';
import { signedLink } from '@travel/application/service/AttachmentLinks';
import {
  isArchived,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { TripBookingAttachmentEntity } from '@travel/domain/entity/TripBookingAttachmentEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import {
  ITripBookingAttachmentRepository,
  ITripBookingRepository,
  ITripRepository,
} from '@travel/domain/repository';
import { isImage } from '@travel/domain/service/AttachmentRules';

export interface BookingAttachmentsResult {
  canWrite: boolean;
  items: ({ thumbUrl?: string } & TripBookingAttachmentEntity)[];
  trip: TripEntity;
}

// Spec 152 FR 15: whoever reads the trip reads the attachments (404 otherwise); images carry a signed thumbnail URL.
export class GetBookingAttachmentsUseCase implements UseCaseWithParams<
  { userId: string } & GetBookingAttachmentsInput,
  BookingAttachmentsResult
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingRepository') private readonly bookings: ITripBookingRepository,
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
    @Inject('IFileTokenSigner') private readonly signer: IFileTokenSigner,
    private readonly env: EnvService,
  ) {}

  async execute(
    params: { userId: string } & GetBookingAttachmentsInput,
  ): Promise<BookingAttachmentsResult> {
    const input = validate(GetBookingAttachmentsSchema, params);
    const booking = await this.bookings.findById(input.bookingId);

    if (!booking) {
      throw new NotFoundException();
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, booking.tripId),
    );
    const now = new Date();
    const items = (await this.attachments.listByBooking(booking.id)).map((item) =>
      isImage(item.extension)
        ? {
            ...item,
            thumbUrl: signedLink(this.signer, {
              attachmentId: item.id,
              disposition: 'inline',
              now,
              ttlSeconds: this.env.fileThumbUrlTtlSeconds,
              userId: params.userId,
              variant: 'thumb',
            }).url,
          }
        : item,
    );

    return { canWrite: !isArchived(input.accessibleOwners, trip), items, trip };
  }
}
