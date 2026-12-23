import { ForbiddenException } from '@nestjs/common';

import { PreviewFinancingInput, PreviewFinancingSchema } from '@finance/application/dto/Financing';
import {
  assertStartMonth,
  assertTermFields,
  FinancingPreview,
  previewOf,
} from '@finance/application/service/FinancingRules';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 24: the live preview of the create/edit form; nothing is stored.
export class PreviewFinancingUseCase implements UseCaseWithParams<
  PreviewFinancingInput,
  FinancingPreview
> {
  async execute(params: PreviewFinancingInput): Promise<FinancingPreview> {
    const input = validate(PreviewFinancingSchema, params);

    if (!hasOwnerAccess(input.accessibleOwners, { owner: input.owner, ownerId: input.ownerId })) {
      throw new ForbiddenException('Owner not accessible');
    }

    assertTermFields(input, true);
    assertStartMonth(input.startMonth, input.today);

    return previewOf({
      amortizationMode:
        input.amortizationMode ??
        (input.installmentAmount === undefined ? 'REDUCE_INSTALLMENT' : 'REDUCE_TERM'),
      feesTotal: input.fees.reduce((total, fee) => total + fee.amount, 0),
      installmentAmount: input.installmentAmount,
      installments: input.installments,
      monthlyAmortization: input.monthlyAmortization,
      principal: input.principal,
      rateUnit: input.rateUnit,
      rateValue: input.rateValue,
      startMonth: input.startMonth,
    });
  }
}
