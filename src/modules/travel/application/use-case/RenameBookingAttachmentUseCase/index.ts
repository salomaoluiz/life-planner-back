import { BadRequestException, Inject, NotFoundException } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { RenameAttachmentInput, RenameAttachmentSchema } from '@travel/application/dto/Attachment';
import {
  ensureOwnerWritable,
  loadReadableTrip,
  requirePlanned,
} from '@travel/application/service/TripAccess';
import { TripBookingAttachmentEntity } from '@travel/domain/entity/TripBookingAttachmentEntity';
import { ITripBookingAttachmentRepository, ITripRepository } from '@travel/domain/repository';
import { normalizeName } from '@travel/domain/service/AttachmentRules';

// Spec 152 FR 19: the extension is not editable; the name is 1–120 characters without `/`, `\` or control characters.
export class RenameBookingAttachmentUseCase implements UseCaseWithParams<
  RenameAttachmentInput,
  { after: TripBookingAttachmentEntity; before: TripBookingAttachmentEntity }
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
  ) {}

  async execute(params: RenameAttachmentInput) {
    const input = validate(RenameAttachmentSchema, params);
    const before = await this.attachments.findById(input.id);

    if (!before) {
      throw new NotFoundException();
    }

    const trip = requirePlanned(
      await loadReadableTrip(this.trips, input.accessibleOwners, before.tripId),
    );

    ensureOwnerWritable(input.accessibleOwners, trip);

    const name = normalizeName(input.name);

    if (!name) {
      throw new BadRequestException('Invalid attachment name');
    }

    return { after: await this.attachments.rename(before.id, name), before };
  }
}
