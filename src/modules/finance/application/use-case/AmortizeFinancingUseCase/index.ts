import { Inject } from '@nestjs/common';

import {
  AmortizeFinancingInput,
  AmortizeFinancingSchema,
} from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { financingError } from '@finance/application/service/FinancingRules';
import { FinancingState, FinancingStateService } from '@finance/application/service/FinancingState';
import { CreateTransactionUseCase } from '@finance/application/use-case/CreateTransactionUseCase';
import { TransactionType } from '@finance/domain/enum';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { amortizationDescription } from '@finance/domain/service/FinancingMessages';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface AmortizeFinancingResult {
  state: FinancingState;
  transactionId: string;
}

// Spec 167 FR 20: a paid expense row linked to the financing plus an EXTRA_PAYMENT event. The caller runs it inside
// one `$transaction` (the activity interceptor of the route does), so the row and the event are written together.
export class AmortizeFinancingUseCase implements UseCaseWithParams<
  AmortizeFinancingInput,
  AmortizeFinancingResult
> {
  constructor(
    @Inject(CreateTransactionUseCase)
    private readonly createTransactionUseCase: CreateTransactionUseCase,
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: AmortizeFinancingInput): Promise<AmortizeFinancingResult> {
    const input = validate(AmortizeFinancingSchema, params);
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

    const { transaction } = await this.createTransactionUseCase.execute({
      accessibleOwners: input.accessibleOwners,
      accountId: input.accountId ?? financing.accountId,
      categoryId: financing.categoryId,
      currency: 'BRL',
      date: input.date,
      description: amortizationDescription(financing.name, input.locale),
      financingId: financing.id,
      owner: financing.owner,
      ownerId: financing.ownerId,
      paid: true,
      today: input.today,
      type: TransactionType.EXPENSE,
      value: input.amount,
    });

    await this.financingRepository.createFinancingEvent({
      createdBy: input.userId,
      date: input.date,
      financingId: financing.id,
      kind: 'EXTRA_PAYMENT',
      mode: input.mode ?? financing.amortizationMode,
      transactionId: transaction.id,
    });

    return {
      state: await this.stateService.sync(financing, input.today, input.locale),
      transactionId: transaction.id,
    };
  }
}
