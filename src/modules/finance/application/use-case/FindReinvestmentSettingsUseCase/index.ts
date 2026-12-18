import { Inject } from '@nestjs/common';

import {
  FindReinvestmentSettingsInput,
  FindReinvestmentSettingsSchema,
} from '@finance/application/dto/Reinvestment';
import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { IReinvestmentSettingsRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 165 FR 10: the stored settings of one owner (undefined = no row = off, no defaults). Used by the sync port to
// short-circuit before reading totals when reinvestment is off.
export class FindReinvestmentSettingsUseCase implements UseCaseWithParams<
  FindReinvestmentSettingsInput,
  InvestmentReinvestmentSettingsEntity | undefined
> {
  constructor(
    @Inject('IReinvestmentSettingsRepository')
    private readonly settingsRepository: IReinvestmentSettingsRepository,
  ) {}

  async execute(
    params: FindReinvestmentSettingsInput,
  ): Promise<InvestmentReinvestmentSettingsEntity | undefined> {
    const input = validate(FindReinvestmentSettingsSchema, params);

    return this.settingsRepository.findSettings({ owner: input.owner, ownerId: input.ownerId });
  }
}
