import { Inject } from '@nestjs/common';

import { FinancingScopeInput, FinancingScopeSchema } from '@finance/application/dto/Financing';
import { loadFinancing } from '@finance/application/service/FinancingAccess';
import { FinancingState, FinancingStateService } from '@finance/application/service/FinancingState';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import {
  buildFinancingHistory,
  FINANCING_HISTORY_PAGE,
  FinancingHistoryItem,
} from '@finance/domain/service/FinancingHistory';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface FinancingDetail {
  history: { items: FinancingHistoryItem[]; nextCursor: null | string };
  state: FinancingState;
}

export function pageOfHistory(
  items: FinancingHistoryItem[],
  offset: number,
): FinancingDetail['history'] {
  const page = items.slice(offset, offset + FINANCING_HISTORY_PAGE);
  const end = offset + page.length;

  return { items: page, nextCursor: end < items.length ? String(end) : null };
}

// Spec 167 FR 30: one financing with its schedule and the first page of "Pagamentos feitos".
export class GetFinancingUseCase implements UseCaseWithParams<
  FinancingScopeInput,
  FinancingDetail
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: FinancingScopeInput): Promise<FinancingDetail> {
    const input = validate(FinancingScopeSchema, params);
    const financing = await loadFinancing(
      this.financingRepository,
      input.accessibleOwners,
      input.id,
      false,
    );
    const [state] = await this.stateService.load([financing], input.today);

    return { history: pageOfHistory(buildFinancingHistory(state), 0), state };
  }
}
