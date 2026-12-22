import { Inject } from '@nestjs/common';

import {
  AdjustFinancingBalanceInput,
  AdjustFinancingBalanceSchema,
} from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { financingError } from '@finance/application/service/FinancingRules';
import { FinancingState, FinancingStateService } from '@finance/application/service/FinancingState';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 21: stores the balance on the bank statement as an event (no transaction); applied at the close of
// the month of its date.
export class AdjustFinancingBalanceUseCase implements UseCaseWithParams<
  AdjustFinancingBalanceInput,
  FinancingState
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: AdjustFinancingBalanceInput): Promise<FinancingState> {
    const input = validate(AdjustFinancingBalanceSchema, params);
    const financing = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      input.id,
      true,
    );

    if (input.date > input.today) {
      throw financingError('FINANCING_DATE_IN_FUTURE', 'The date cannot be in the future');
    }

    const [before] = await this.stateService.load([financing], input.today);

    if (before.schedule.next === null) {
      throw financingError('FINANCING_PAID_OFF', 'This financing is paid off');
    }

    await this.financingRepository.createFinancingEvent({
      balance: input.balance,
      createdBy: input.userId,
      date: input.date,
      financingId: financing.id,
      kind: 'BALANCE_ADJUSTMENT',
    });

    return this.stateService.sync(financing, input.today, input.locale);
  }
}
