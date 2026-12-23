import { Inject } from '@nestjs/common';

import {
  SimulateFinancingInput,
  SimulateFinancingSchema,
} from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { financingError } from '@finance/application/service/FinancingRules';
import { FinancingStateService, scheduleOf } from '@finance/application/service/FinancingState';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { addMonths } from '@finance/domain/service/FinancingSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface FinancingSimulation {
  balance: number;
  // Spec 171: the fixed installment after the change (kept for reduce term, the new one for reduce installment); null in SAC.
  installmentAmount: null | number;
  installments: number;
  interestSaved: number;
  lastMonth: null | string;
  nextAmortization: number;
  nextInstallment: number;
}

// Spec 167 FR 24: what an extra amortization of `amount` dated today would do. The extra goes to the current month
// (like "Amortizar"); its effect starts on the next month, so the balance and the next installment shown are the
// ones of the month after the current one.
export class SimulateFinancingUseCase implements UseCaseWithParams<
  SimulateFinancingInput,
  FinancingSimulation
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: SimulateFinancingInput): Promise<FinancingSimulation> {
    const input = validate(SimulateFinancingSchema, params);
    const financing = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      input.id,
      false,
    );
    const [state] = await this.stateService.load([financing], input.today);

    if (state.schedule.next === null) {
      throw financingError('FINANCING_PAID_OFF', 'This financing is paid off');
    }

    const month = input.today.slice(0, 7);
    const simulated = scheduleOf(
      financing,
      [
        ...state.payments,
        {
          amount: input.amount,
          date: input.today,
          description: '',
          eventId: 'simulation',
          financingId: financing.id,
          mode: input.mode ?? financing.amortizationMode,
          month: null,
          transactionId: 'simulation',
        },
      ],
      state.events,
      month,
    );
    const after = simulated.months.find((row) => row.month === addMonths(month, 1));

    return {
      balance: after?.opening ?? 0,
      installmentAmount: after?.installmentAmount ?? null,
      installments: after ? simulated.months.filter((row) => row.month >= after.month).length : 0,
      interestSaved: state.schedule.interestToPay - simulated.interestToPay,
      lastMonth: simulated.lastMonth,
      nextAmortization: after?.amortization ?? 0,
      nextInstallment: after?.installment ?? 0,
    };
  }
}
