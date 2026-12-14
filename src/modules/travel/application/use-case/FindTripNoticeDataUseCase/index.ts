import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { FindTripNoticeDataInput, FindTripNoticeDataSchema } from '@travel/application/dto/Notice';
import { NoticeData } from '@travel/domain/entity/TripNoticeEntity';
import { ITripNoticeRepository } from '@travel/domain/repository';

// Spec 157 section 11: the candidate trips of a page of users with their bookings and open checklist items, in three
// queries for the whole page.
export class FindTripNoticeDataUseCase implements UseCaseWithParams<
  FindTripNoticeDataInput,
  NoticeData
> {
  constructor(@Inject('ITripNoticeRepository') private readonly notices: ITripNoticeRepository) {}

  async execute(params: FindTripNoticeDataInput): Promise<NoticeData> {
    const input = validate(FindTripNoticeDataSchema, params);

    return this.notices.findData(input.userIds, input.from, input.to);
  }
}
