import { Inject } from '@nestjs/common';
import { z } from 'zod';

import { AccessibleOwnersSchema, CalendarDateSchema } from '@finance/application/dto/FinanceCommon';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { FinancingStateService } from '@finance/application/service/FinancingState';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const UnlinkSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  today: CalendarDateSchema,
  transactionId: z.string().min(1),
});
export type UnlinkTransactionFromFinancingInput = z.input<typeof UnlinkSchema>;

// Spec 167 FR 26: "Desvincular do financiamento" clears `financing_id`/`financing_month` of a payment row and
// recalculates the financing's open item. A row without a financing is left alone.
export class UnlinkTransactionFromFinancingUseCase implements UseCaseWithParams<
  UnlinkTransactionFromFinancingInput,
  void
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: UnlinkTransactionFromFinancingInput): Promise<void> {
    const input = validate(UnlinkSchema, params);
    const financingId = await this.financingRepository.findFinancingIdOfTransaction(
      input.transactionId,
    );

    if (!financingId) {
      return;
    }

    const financing = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      financingId,
      true,
    );

    await this.financingRepository.unlinkTransactionFromFinancing(input.transactionId);
    await this.stateService.sync(financing, input.today);
  }
}
