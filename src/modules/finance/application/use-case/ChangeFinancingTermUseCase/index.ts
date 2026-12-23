import { Inject } from '@nestjs/common';

import {
  ChangeFinancingTermInput,
  ChangeFinancingTermSchema,
} from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { assertTermFields, financingError } from '@finance/application/service/FinancingRules';
import {
  FinancingState,
  FinancingStateService,
  scheduleOf,
} from '@finance/application/service/FinancingState';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import {
  FIXED_MAX_MONTHS,
  minimumInstallmentOf,
  monthlyRate,
} from '@finance/domain/service/FinancingSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 22, 171 FR 11: the term from the next installment, stored as a TERM_CHANGE event (remaining installments,
// or the monthly amortization turned into them) or a PAYMENT_CHANGE event (fixed installment amount) dated today.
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

    assertTermFields(input, true);

    const next = before.schedule.next;

    if (input.installmentAmount !== undefined) {
      const minimum = minimumInstallmentOf(
        next.opening,
        financing.feesTotal,
        monthlyRate(financing.rateValue, financing.rateUnit),
      );

      if (input.installmentAmount < minimum) {
        throw financingError(
          'FINANCING_INSTALLMENT_TOO_LOW',
          'The installment does not cover the interest and fees of the month',
          { minimum },
        );
      }

      const after = scheduleOf(
        financing,
        before.payments,
        [
          ...before.events,
          new FinancingEventEntity({
            createdAt: new Date(),
            date: input.today,
            financingId: financing.id,
            id: 'preview',
            installmentAmount: input.installmentAmount,
            kind: 'PAYMENT_CHANGE',
          }),
        ],
        input.today.slice(0, 7),
      );

      if (
        after.months.length >= FIXED_MAX_MONTHS &&
        after.months[after.months.length - 1].balanceAfter > 0
      ) {
        throw financingError(
          'FINANCING_TERM_INVALID',
          'The term must be between 1 and 600 installments',
        );
      }

      await this.financingRepository.createFinancingEvent({
        createdBy: input.userId,
        date: input.today,
        financingId: financing.id,
        installmentAmount: input.installmentAmount,
        kind: 'PAYMENT_CHANGE',
      });
    } else {
      const installments =
        input.installments ?? Math.ceil(next.opening / (input.monthlyAmortization as number));

      if (installments < 1 || installments > 600) {
        throw financingError(
          'FINANCING_TERM_INVALID',
          'The term must be between 1 and 600 installments',
        );
      }

      await this.financingRepository.createFinancingEvent({
        createdBy: input.userId,
        date: input.today,
        financingId: financing.id,
        installments,
        kind: 'TERM_CHANGE',
      });
    }

    return this.stateService.sync(financing, input.today, input.locale);
  }
}
