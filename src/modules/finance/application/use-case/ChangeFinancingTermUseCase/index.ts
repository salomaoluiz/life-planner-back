import { Inject } from '@nestjs/common';

import {
  ChangeFinancingTermInput,
  ChangeFinancingTermSchema,
} from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { financingError } from '@finance/application/service/FinancingRules';
import { FinancingState, FinancingStateService } from '@finance/application/service/FinancingState';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 22: the remaining installments from the next installment, stored as a TERM_CHANGE event dated today.
export class ChangeFinancingTermUseCase implements UseCaseWithParams<
  ChangeFinancingTermInput,
  FinancingState
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: ChangeFinancingTermInput): Promise<FinancingState> {
    const input = validate(ChangeFinancingTermSchema, params);
    const financing = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      input.id,
      true,
    );
    const [before] = await this.stateService.load([financing], input.today);

    if (before.schedule.next === null) {
      throw financingError('FINANCING_PAID_OFF', 'This financing is paid off');
    }

    await this.financingRepository.createFinancingEvent({
      createdBy: input.userId,
      date: input.today,
      financingId: financing.id,
      installments: input.installments,
      kind: 'TERM_CHANGE',
    });

    return this.stateService.sync(financing, input.today, input.locale);
  }
}
