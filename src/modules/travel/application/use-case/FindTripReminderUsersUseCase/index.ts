import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import {
  FindTripReminderUsersInput,
  FindTripReminderUsersSchema,
} from '@travel/application/dto/Notice';
import { ITripNoticeRepository } from '@travel/domain/repository';

// Spec 157 FR 9: the user ids the reminder step looks at, ONE query for every trip in the window.
export class FindTripReminderUsersUseCase implements UseCaseWithParams<
  FindTripReminderUsersInput,
  string[]
> {
  constructor(@Inject('ITripNoticeRepository') private readonly notices: ITripNoticeRepository) {}

  async execute(params: FindTripReminderUsersInput): Promise<string[]> {
    const input = validate(FindTripReminderUsersSchema, params);

    return this.notices.findReminderUserIds(input.from, input.to);
  }
}
