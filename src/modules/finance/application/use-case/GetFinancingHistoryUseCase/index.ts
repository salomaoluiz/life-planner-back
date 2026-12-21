import { Inject } from '@nestjs/common';

import {
  GetFinancingHistoryInput,
  GetFinancingHistorySchema,
} from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { FinancingStateService } from '@finance/application/service/FinancingState';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { buildFinancingHistory } from '@finance/domain/service/FinancingHistory';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

import { FinancingDetail, pageOfHistory } from '../GetFinancingUseCase';

// Spec 167: the next pages of the payment history (offset cursor, 30 per page).
export class GetFinancingHistoryUseCase implements UseCaseWithParams<
  GetFinancingHistoryInput,
  FinancingDetail['history']
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: GetFinancingHistoryInput): Promise<FinancingDetail['history']> {
    const input = validate(GetFinancingHistorySchema, params);
    const financing = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      input.id,
      false,
    );
    const [state] = await this.stateService.load([financing], input.today);

    return pageOfHistory(buildFinancingHistory(state), Number(input.cursor ?? 0));
  }
}
