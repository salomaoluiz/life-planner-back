import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { CountAttachmentsInput, CountAttachmentsSchema } from '@travel/application/dto/Attachment';
import { ITripBookingAttachmentRepository } from '@travel/domain/repository';

// Spec 152 FR 15: `attachmentCount` of the booking reads, one grouped count per request. Bookings without files are absent.
export class CountBookingAttachmentsUseCase implements UseCaseWithParams<
  CountAttachmentsInput,
  Record<string, number>
> {
  constructor(
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
  ) {}

  async execute(params: CountAttachmentsInput): Promise<Record<string, number>> {
    const input = validate(CountAttachmentsSchema, params);

    return Object.fromEntries(await this.attachments.countByBookings(input.bookingIds));
  }
}
