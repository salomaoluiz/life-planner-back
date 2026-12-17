import { ForbiddenException, Inject, Optional } from '@nestjs/common';

import {
  GetReinvestmentSettingsInput,
  GetReinvestmentSettingsSchema,
  ReinvestmentSettingsView,
} from '@finance/application/dto/Reinvestment';
import { loadReinvestmentPreview } from '@finance/application/service/ReinvestmentSettingsPreview';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  IReinvestmentSettingsRepository,
  IReinvestmentTotalsSource,
  REINVESTMENT_TOTALS_SOURCE,
} from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

// Spec 165 FR 10: settings of one owner (off by default) plus the current-month preview: received investment incomes
// converted to BRL, rounded up to the next R$ 50.
export class GetReinvestmentSettingsUseCase implements UseCaseWithParams<
  GetReinvestmentSettingsInput,
  ReinvestmentSettingsView
> {
  constructor(
    @Inject('IReinvestmentSettingsRepository')
    private readonly settingsRepository: IReinvestmentSettingsRepository,
    @Optional()
    @Inject(REINVESTMENT_TOTALS_SOURCE)
    private readonly totalsSource?: IReinvestmentTotalsSource,
  ) {}

  async execute(params: GetReinvestmentSettingsInput): Promise<ReinvestmentSettingsView> {
    const input = validate(GetReinvestmentSettingsSchema, params);
    const target = { owner: input.owner, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('Owner not accessible');
    }

    const month = input.month ?? currentMonth();
    const settings = await this.settingsRepository.findSettings(target);
    const preview = await loadReinvestmentPreview(this.totalsSource, { ...target, month });

    return {
      accountId: settings?.accountId ?? null,
      categoryId: settings?.categoryId ?? null,
      enabled: settings?.enabled ?? false,
      owner: input.owner,
      ownerId: input.ownerId,
      preview,
    };
  }
}
