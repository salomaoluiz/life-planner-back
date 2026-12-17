import { Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { EnvService } from '@shared/infra/env/env.service';
import { IFileTokenSigner } from '@shared/infra/file-token/types';
import { validate } from '@shared/infra/validation';
import {
  SignAttachmentLinkInput,
  SignAttachmentLinkSchema,
} from '@travel/application/dto/Attachment';
import { SignedLink, signedLink } from '@travel/application/service/AttachmentLinks';
import { loadReadableTrip, requirePlanned } from '@travel/application/service/TripAccess';
import { ITripBookingAttachmentRepository, ITripRepository } from '@travel/domain/repository';

// Spec 152 FR 16: the signing user must read the trip now; the link is not revoked when access is lost later.
export class SignAttachmentLinkUseCase implements UseCaseWithParams<
  SignAttachmentLinkInput,
  SignedLink
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
    @Inject('IFileTokenSigner') private readonly signer: IFileTokenSigner,
    private readonly env: EnvService,
  ) {}

  async execute(params: SignAttachmentLinkInput): Promise<SignedLink> {
    const input = validate(SignAttachmentLinkSchema, params);
    const attachment = await this.attachments.findById(input.id);

    if (!attachment) {
      throw new NotFoundException();
    }

    requirePlanned(await loadReadableTrip(this.trips, input.accessibleOwners, attachment.tripId));

    return signedLink(this.signer, {
      attachmentId: attachment.id,
      disposition: input.disposition ?? 'inline',
      now: new Date(),
      ttlSeconds: this.env.fileUrlTtlSeconds,
      userId: input.userId,
      variant: input.variant ?? 'original',
    });
  }
}
