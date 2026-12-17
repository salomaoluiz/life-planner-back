import { ForbiddenException, Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { IFileTokenSigner } from '@shared/infra/file-token/types';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { FileStream, IFileStorage } from '@shared/infra/storage/types';
import { validate } from '@shared/infra/validation';
import {
  GetAttachmentFileInput,
  GetAttachmentFileSchema,
} from '@travel/application/dto/Attachment';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { TripBookingAttachmentEntity } from '@travel/domain/entity/TripBookingAttachmentEntity';
import { ITripBookingAttachmentRepository, ITripRepository } from '@travel/domain/repository';

export interface AttachmentFile {
  attachment: TripBookingAttachmentEntity;
  contentType: string;
  // Present for a signed request: the link's expiry (unix seconds), for the cache lifetime.
  exp?: number;
  size: number;
  stream: FileStream;
}

// Spec 152 FR 16: a signed request proves the link (403 when expired or altered) and still needs the row (404 when
// deleted); a JWT request needs read access to the trip. Nothing reads the bytes into memory.
export class GetAttachmentFileUseCase implements UseCaseWithParams<
  GetAttachmentFileInput,
  AttachmentFile
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
    @Inject('IFileStorage') private readonly storage: IFileStorage,
    @Inject('IFileTokenSigner') private readonly signer: IFileTokenSigner,
    @Inject('ILogger') private readonly logger: ILogger,
  ) {}

  async execute(params: GetAttachmentFileInput): Promise<AttachmentFile> {
    const input = validate(GetAttachmentFileSchema, params);

    if (
      input.access.mode === 'signed' &&
      !this.signer.verify(
        {
          attachmentId: input.id,
          disposition: input.disposition,
          exp: input.access.exp,
          userId: input.access.userId,
          variant: input.variant,
        },
        input.access.sig,
      )
    ) {
      throw new ForbiddenException({
        code: 'ATTACHMENT_LINK_INVALID',
        message: 'The link is invalid or expired',
        statusCode: 403,
      });
    }

    const attachment = await this.attachments.findById(input.id);
    const key = input.variant === 'thumb' ? attachment?.thumbKey : attachment?.storageKey;

    if (!attachment || !key) {
      throw new NotFoundException();
    }

    if (input.access.mode === 'jwt') {
      requirePlanned(
        await loadReadableTrip(this.trips, input.access.accessibleOwners, attachment.tripId),
      );
    }

    const file = await this.storage.getStream(key);

    if (!file) {
      this.logger.log(LogLevel.ERROR, 'Attachment file is missing in the storage', {
        attachmentId: attachment.id,
        module: 'GetAttachmentFileUseCase',
      });
      throw new NotFoundException();
    }

    return {
      attachment,
      contentType: input.variant === 'thumb' ? 'image/webp' : attachment.contentType,
      ...(input.access.mode === 'signed' ? { exp: input.access.exp } : {}),
      size: file.size,
      stream: file.stream,
    };
  }
}
