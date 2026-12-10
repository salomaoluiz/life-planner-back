import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { FileBytesInput, FileBytesSchema } from '@travel/application/dto/Attachment';
import { ITripBookingAttachmentRepository } from '@travel/domain/repository';

// Spec 152 FR 4: the bytes the travel module stores for an owner; the API adds what other modules store.
export class GetTripFileBytesByOwnerUseCase implements UseCaseWithParams<FileBytesInput, number> {
  constructor(
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
  ) {}

  async execute(params: FileBytesInput): Promise<number> {
    const input = validate(FileBytesSchema, params);

    return this.attachments.bytesByOwner(input.owner, input.ownerId);
  }
}
