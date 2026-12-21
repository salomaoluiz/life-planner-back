import { Inject } from '@nestjs/common';

import { GetFinancingsInput, GetFinancingsSchema } from '@finance/application/dto/Financing';
import { FinancingState, FinancingStateService } from '@finance/application/service/FinancingState';
import { narrowOwners } from '@finance/domain/entity/OwnerAccess';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

export interface FinancingList {
  states: FinancingState[];
  totals: FinancingTotals;
}
export interface FinancingTotals {
  balance: number;
  interestPaidYear: number;
  nextInstallments: number;
}

export function isPaidOff(state: FinancingState): boolean {
  return state.schedule.next === null;
}

// Spec 167 FR 3, 29: the financings of the readable owners (ACTIVE: not paid off and not archived; PAID_OFF: paid off or
// archived) and the three list tiles over the active ones.
export class GetFinancingsUseCase implements UseCaseWithParams<GetFinancingsInput, FinancingList> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: GetFinancingsInput): Promise<FinancingList> {
    const input = validate(GetFinancingsSchema, params);
    const owners = narrowOwners(input.accessibleOwners, input.ownerIds);

    if (owners.length === 0) {
      return { states: [], totals: { balance: 0, interestPaidYear: 0, nextInstallments: 0 } };
    }

    const financings = await this.financingRepository.findFinancingsByOwners(owners);
    const all = await this.stateService.load(financings, input.today);

    // Spec 167 FR 14: the safety net of the monthly job; writes only when the current month's item is missing.
    for (const [index, state] of all.entries()) {
      if (!state.item && state.financing.archivedAt === null) {
        const created = await this.stateService.syncState(state, input.today);

        all[index] = { ...state, item: created ?? undefined };
      }
    }
    const active = all.filter((state) => state.financing.archivedAt === null && !isPaidOff(state));
    const month = input.today.slice(0, 7);
    const year = input.today.slice(0, 4);

    return {
      states: input.status === 'ACTIVE' ? active : all.filter((state) => !active.includes(state)),
      totals: {
        balance: active.reduce((total, state) => total + state.schedule.balance, 0),
        interestPaidYear: all.reduce(
          (total, state) =>
            total +
            state.schedule.months
              .filter((row) => row.month.startsWith(year))
              .reduce((sum, row) => sum + (row.paid?.interest ?? 0), 0),
          0,
        ),
        nextInstallments: active.reduce(
          (total, state) =>
            total + (state.schedule.next?.month === month ? state.schedule.next.installment : 0),
          0,
        ),
      },
    };
  }
}
