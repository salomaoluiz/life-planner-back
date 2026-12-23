import { Inject } from '@nestjs/common';

import { UpdateFinancingInput, UpdateFinancingSchema } from '@finance/application/dto/Financing';
import {
  assertFinancingTargets,
  loadFinancing,
} from '@finance/application/service/FinancingAccess';
import {
  assertStartMonth,
  assertTermFields,
  projectSchedule,
  resolveInstallments,
} from '@finance/application/service/FinancingRules';
import { FinancingState, FinancingStateService } from '@finance/application/service/FinancingState';
import {
  IFinanceAccountRepository,
  IFinanceCategoryRepository,
  IFinanceFinancingRepository,
} from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 4: every field can change; the open item of the month is recalculated in the same transaction.
export class UpdateFinancingUseCase implements UseCaseWithParams<
  UpdateFinancingInput,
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

  async execute(params: UpdateFinancingInput): Promise<FinancingState> {
    const input = validate(UpdateFinancingSchema, params);
    const current = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      input.id,
      true,
    );
    const accountId = input.accountId ?? current.accountId;
    const categoryId = input.categoryId ?? current.categoryId;

    if (accountId !== current.accountId || categoryId !== current.categoryId) {
      await assertFinancingTargets(
        { accounts: this.accountRepository, categories: this.categoryRepository },
        {
          accessibleOwners: input.accessibleOwners,
          accountId,
          categoryId,
          owner: current.owner,
          ownerId: current.ownerId,
        },
      );
    }
    if (input.startMonth !== undefined && input.startMonth !== current.startMonth) {
      assertStartMonth(input.startMonth, input.today);
    }

    assertTermFields(input, false);

    const principal = input.principal ?? current.principal;
    const termSent =
      input.installments !== undefined ||
      input.monthlyAmortization !== undefined ||
      input.installmentAmount !== undefined;
    // Spec 171 FR 13: the kind of the financing, or the one the sent term field asks for.
    const fixed = termSent
      ? input.installmentAmount !== undefined
      : current.termKind === 'FIXED_INSTALLMENT';
    const installmentAmount = fixed
      ? (input.installmentAmount ?? (current.installmentAmount as number))
      : undefined;
    const fees = input.fees ?? current.fees;
    let installmentsSac: number | undefined;
    if (!fixed) {
      installmentsSac = termSent
        ? resolveInstallments({
            installments: input.installments,
            monthlyAmortization: input.monthlyAmortization,
            principal,
          })
        : current.installments;
    }
    const projection = projectSchedule({
      amortizationMode: input.amortizationMode ?? current.amortizationMode,
      feesTotal: fees.reduce((total, fee) => total + fee.amount, 0),
      installmentAmount,
      installments: installmentsSac,
      principal,
      rateUnit: input.rateUnit ?? current.rateUnit,
      rateValue: input.rateValue ?? current.rateValue,
      startMonth: input.startMonth ?? current.startMonth,
    });
    const installments = projection.installments;
    const kindChanged = projection.termKind !== current.termKind;

    let archivedAt: Date | null | undefined;

    if (input.archived !== undefined) {
      archivedAt = input.archived ? (current.archivedAt ?? new Date()) : null;
    }

    const updated = await this.financingRepository.updateFinancing(current.id, {
      accountId: input.accountId,
      amortizationMode: input.amortizationMode,
      archivedAt,
      categoryId: input.categoryId,
      color: input.color,
      fees: input.fees,
      icon: input.icon,
      installmentAmount:
        projection.installmentAmount === current.installmentAmount
          ? undefined
          : projection.installmentAmount,
      installments: installments === current.installments ? undefined : installments,
      name: input.name,
      notes: input.notes,
      paymentDay: input.paymentDay,
      principal: input.principal,
      rateUnit: input.rateUnit,
      rateValue: input.rateValue,
      startMonth: input.startMonth,
      termKind: kindChanged ? projection.termKind : undefined,
    });

    return this.stateService.sync(updated, input.today, input.locale);
  }
}
