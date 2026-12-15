import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { SetSplitSettingsInput } from '@travel/application/dto/Split';
import { loadWritableSplitContext } from '@travel/application/service/TripSplitContext';
import { ITripRepository, ITripSplitRepository } from '@travel/domain/repository';

// Spec 159 FR 4: turns the split on or off and sets the default rule. Disabling keeps everything stored.
export class SetTripSplitSettingsUseCase implements UseCaseWithParams<SetSplitSettingsInput, void> {
  constructor(
    @Inject('ITripRepository') private readonly trips: ITripRepository,
    @Inject('ITripSplitRepository') private readonly split: ITripSplitRepository,
  ) {}

  async execute(params: SetSplitSettingsInput): Promise<void> {
    await loadWritableSplitContext(this.trips, this.split, params.accessibleOwners, params.tripId);
    await this.split.saveSettings(
      params.tripId,
      { defaultRule: params.defaultRule, enabled: params.enabled },
      params.userId,
    );
  }
}
