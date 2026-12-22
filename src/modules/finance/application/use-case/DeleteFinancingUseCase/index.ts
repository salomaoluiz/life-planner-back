import { Inject } from '@nestjs/common';

import { DeleteFinancingInput, DeleteFinancingSchema } from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

// Spec 167 FR 5: removes the financing, its fees, events and open items; payment rows stay as ordinary expenses.
export class DeleteFinancingUseCase implements UseCaseWithParams<DeleteFinancingInput, void> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
  ) {}

  async execute(params: DeleteFinancingInput): Promise<void> {
    const input = validate(DeleteFinancingSchema, params);
    const financing = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      input.id,
      true,
    );

    await this.financingRepository.deleteFinancing(financing.id);
  }
}
