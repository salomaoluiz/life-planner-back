import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ConvertMembersInput, ConvertMembersSchema } from '@travel/application/dto/Trip';
import { ITripNoticeRepository, ITripRepository } from '@travel/domain/repository';

// Spec 143 section 4: a member that leaves (or is removed from, or deletes the account in) a family stays on its trips
// as a guest with their current name; the traveler id is kept. Idempotent; returns the rows converted.
export class ConvertMemberTravelersToGuestsUseCase implements UseCaseWithParams<
  ConvertMembersInput,
  number
> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripNoticeRepository') private readonly notices: ITripNoticeRepository,
  ) {}

  async execute(params: ConvertMembersInput): Promise<number> {
    const input = validate(ConvertMembersSchema, params);

    // Spec 157: the leaver's last notified budget states of the family's trips go with them.
    await this.notices.deleteBudgetStatesOfMember(input.userId, input.familyId);

    return this.trips.convertMembersToGuests(input.userId, input.familyId);
  }
}
