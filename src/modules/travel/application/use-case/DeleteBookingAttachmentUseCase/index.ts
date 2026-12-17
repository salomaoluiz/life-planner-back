import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetAttachmentInput, GetAttachmentSchema } from '@travel/application/dto/Attachment';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { DeletedFiles } from '@travel/domain/entity/TripBookingAttachmentEntity';
import { ITripBookingAttachmentRepository, ITripRepository } from '@travel/domain/repository';

// Spec 152 FR 18: deletes the row; the caller removes the two keys AFTER the commit.
export class DeleteBookingAttachmentUseCase implements UseCaseWithParams<
  GetAttachmentInput,
  DeletedFiles
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
  ) {}

  async execute(params: GetAttachmentInput): Promise<DeletedFiles> {
    const input = validate(GetAttachmentSchema, params);
    const attachment = await this.attachments.findById(input.id);

    if (!attachment) {
      throw new NotFoundException();
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, attachment.tripId),
    );

    ensureOwnerWritable(input.accessibleOwners, trip);
    await this.attachments.delete(attachment.id);

    return {
      storageKeys: attachment.thumbKey
        ? [attachment.storageKey, attachment.thumbKey]
        : [attachment.storageKey],
    };
  }
}
