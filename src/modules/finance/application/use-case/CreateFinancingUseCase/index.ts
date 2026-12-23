import { ForbiddenException, Inject } from '@nestjs/common';

import { CreateFinancingInput, CreateFinancingSchema } from '@finance/application/dto/Financing';
import { assertFinancingTargets } from '@finance/application/service/FinancingAccess';
import {
  assertStartMonth,
  assertTermFields,
  projectSchedule,
} from '@finance/application/service/FinancingRules';
import { FinancingState, FinancingStateService } from '@finance/application/service/FinancingState';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  IFinanceAccountRepository,
  IFinanceCategoryRepository,
  IFinanceFinancingRepository,
} from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 1, 14: creates the financing and, when the current month has an installment, its "To record" item.
export class CreateFinancingUseCase implements UseCaseWithParams<
  CreateFinancingInput,
  FinancingState
> {
  constructor(
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
    @Inject('IFinanceCategoryRepository')
    private readonly categoryRepository: IFinanceCategoryRepository,
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: CreateFinancingInput): Promise<FinancingState> {
    const input = validate(CreateFinancingSchema, params);
    const target = { owner: input.owner, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, target);
    assertStartMonth(input.startMonth, input.today);
    await assertFinancingTargets(
      { accounts: this.accountRepository, categories: this.categoryRepository },
      {
        ...target,
        accessibleOwners: input.accessibleOwners,
        accountId: input.accountId,
        categoryId: input.categoryId,
      },
    );

    assertTermFields(input, true);

    const amortizationMode =
      input.amortizationMode ??
      (input.installmentAmount === undefined ? 'REDUCE_INSTALLMENT' : 'REDUCE_TERM');
    // Spec 171 FR 1-2: a fixed installment stores the months computed now, so `installments` stays valid.
    const projection = projectSchedule({
      amortizationMode,
      feesTotal: input.fees.reduce((total, fee) => total + fee.amount, 0),
      installmentAmount: input.installmentAmount,
      installments: input.installments,
      monthlyAmortization: input.monthlyAmortization,
      principal: input.principal,
      rateUnit: input.rateUnit,
      rateValue: input.rateValue,
      startMonth: input.startMonth,
    });

    const financing = await this.financingRepository.createFinancing({
      accountId: input.accountId,
      amortizationMode,
      categoryId: input.categoryId,
      color: input.color,
      createdBy: input.userId,
      fees: input.fees,
      icon: input.icon,
      installmentAmount: projection.installmentAmount,
      installments: projection.installments,
      name: input.name,
      notes: input.notes,
      owner: input.owner,
      ownerId: input.ownerId,
      paymentDay: input.paymentDay,
      principal: input.principal,
      rateUnit: input.rateUnit,
      rateValue: input.rateValue,
      startMonth: input.startMonth,
      termKind: projection.termKind,
    });

    return this.stateService.sync(financing, input.today, input.locale);
  }
}
