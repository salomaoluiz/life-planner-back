import { Inject } from '@nestjs/common';

import {
  SyncFinancingItemsInput,
  SyncFinancingItemsSchema,
} from '@finance/application/dto/Financing';
import { FinancingStateService } from '@finance/application/service/FinancingState';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 15: recalculates the OPEN item of the current month of each financing (the caller's transaction).
// Automatic write: records no activity.
export class SyncFinancingItemsUseCase implements UseCaseWithParams<SyncFinancingItemsInput, void> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: SyncFinancingItemsInput): Promise<void> {
    const input = validate(SyncFinancingItemsSchema, params);

    for (const id of new Set(input.financingIds)) {
      const financing = await this.financingRepository.findFinancingById(id);

      if (financing) {
        await this.stateService.sync(financing, input.today, input.locale);
      }
    }
  }
}
