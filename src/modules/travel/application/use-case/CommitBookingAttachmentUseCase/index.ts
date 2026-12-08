import { Inject, UnprocessableEntityException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { EnvService } from '@shared/infra/env/env.service';
import { validate } from '@shared/infra/validation';
import { CommitAttachmentInput, CommitAttachmentSchema } from '@travel/application/dto/Attachment';
import { TripBookingAttachmentEntity } from '@travel/domain/entity/TripBookingAttachmentEntity';
import { ITripBookingAttachmentRepository } from '@travel/domain/repository';
import { exceedsBookingLimit, wouldExceedQuota } from '@travel/domain/service/AttachmentRules';

export interface CommittedAttachment {
  item: TripBookingAttachmentEntity;
  // Bytes of the owner after this upload (for `limits.quota`).
  usedBytes: number;
}

// Spec 152 FR 11 (d)–(e): under the trip lock and the owner's advisory lock, check the count and the quota and insert.
// The caller deletes the keys when this fails.
export class CommitBookingAttachmentUseCase implements UseCaseWithParams<
  CommitAttachmentInput,
  CommittedAttachment
> {
  constructor(
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
    private readonly env: EnvService,
  ) {}

  async execute(params: CommitAttachmentInput): Promise<CommittedAttachment> {
    const { prepared, userId } = validate(CommitAttachmentSchema, params);

    return this.attachments.withUploadLock(
      prepared.tripId,
      prepared.owner,
      prepared.ownerId,
      async () => {
        const max = this.env.tripBookingMaxAttachments;

        if (exceedsBookingLimit(await this.attachments.countByBooking(prepared.bookingId), max)) {
          throw new UnprocessableEntityException({
            code: 'ATTACHMENT_BOOKING_LIMIT',
            max,
            message: `This booking already has ${max} attachments`,
            statusCode: 422,
          });
        }

        const used = await this.attachments.bytesByOwner(prepared.owner, prepared.ownerId);
        const added = prepared.sizeBytes + prepared.thumbSizeBytes;
        const limit = this.env.fileOwnerQuotaBytes;

        if (wouldExceedQuota(used, added, limit)) {
          throw new UnprocessableEntityException({
            code: 'ATTACHMENT_QUOTA_EXCEEDED',
            limitBytes: limit,
            message: 'No space left for attachments',
            statusCode: 422,
            usedBytes: used,
          });
        }

        const item = await this.attachments.insert({
          bookingId: prepared.bookingId,
          contentType: prepared.contentType,
          extension: prepared.extension,
          height: prepared.height,
          id: prepared.id,
          name: prepared.name,
          sha256: prepared.sha256,
          sizeBytes: prepared.sizeBytes,
          storageKey: prepared.storageKey,
          thumbKey: prepared.thumbKey,
          thumbSizeBytes: prepared.thumbSizeBytes,
          tripId: prepared.tripId,
          uploadedBy: userId,
          width: prepared.width,
        });

        return { item, usedBytes: used + added };
      },
    );
  }
}
