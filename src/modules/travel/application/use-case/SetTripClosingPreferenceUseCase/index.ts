import { Inject } from '@nestjs/common';
import { z } from 'zod';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { ITripClosingRepository } from '@travel/domain/repository';

const Schema = z.object({
  iofBp: z.number().int().min(0).max(2000),
  userId: z.string().min(1),
});

export type SetTripClosingPreferenceInput = z.input<typeof Schema>;

// Spec 163 FR 9: the IOF % of the last invoice check, remembered per user.
export class SetTripClosingPreferenceUseCase implements UseCaseWithParams<
  SetTripClosingPreferenceInput,
  void
> {
  constructor(@Inject('ITripClosingRepository') private readonly closing: ITripClosingRepository) {}

  async execute(params: SetTripClosingPreferenceInput): Promise<void> {
    const input = validate(Schema, params);

    await this.closing.setIofBp(input.userId, input.iofBp);
  }
}
