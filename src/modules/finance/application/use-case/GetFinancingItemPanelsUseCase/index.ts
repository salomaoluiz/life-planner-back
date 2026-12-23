import { Inject } from '@nestjs/common';
import { z } from 'zod';

import { AccessibleOwnersSchema, CalendarDateSchema } from '@finance/application/dto/FinanceCommon';
import { FinancingStateService } from '@finance/application/service/FinancingState';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IFinanceFinancingRepository } from '@finance/domain/repository';
import { FinancingMode, FinancingTermKind } from '@finance/domain/service/FinancingSchedule';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const GetFinancingItemPanelsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  financingIds: z.array(z.string().min(1)),
  today: CalendarDateSchema,
});
export interface FinancingItemPanel {
  amortization: number;
  color: null | string;
  fees: number;
  icon: null | string;
  id: string;
  // Spec 171: the fixed installment in force this month (null: SAC).
  installmentAmount: null | number;
  interest: number;
  mode: FinancingMode;
  month: string;
  name: string;
  termKind: FinancingTermKind;
}
export type GetFinancingItemPanelsInput = z.input<typeof GetFinancingItemPanelsSchema>;

// Spec 167 §7: the numbers behind a FINANCING item ("amortização, juros, taxas") for the record panel of the inbox.
export class GetFinancingItemPanelsUseCase implements UseCaseWithParams<
  GetFinancingItemPanelsInput,
  FinancingItemPanel[]
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject(FinancingStateService)
    private readonly stateService: FinancingStateService,
  ) {}

  async execute(params: GetFinancingItemPanelsInput): Promise<FinancingItemPanel[]> {
    const input = validate(GetFinancingItemPanelsSchema, params);
    const financings = (
      await Promise.all(
        [...new Set(input.financingIds)].map(async (id) =>
          this.financingRepository.findFinancingById(id),
        ),
      )
    ).filter(
      (financing) => financing !== undefined && hasOwnerAccess(input.accessibleOwners, financing),
    );
    const states = await this.stateService.load(
      financings.filter((financing) => financing !== undefined),
      input.today,
    );
    const month = input.today.slice(0, 7);

    return states.flatMap((state) => {
      const row = state.schedule.months.find((entry) => entry.month === month);

      return row
        ? [
            {
              amortization: row.amortization,
              color: state.financing.color,
              fees: row.fees,
              icon: state.financing.icon,
              id: state.financing.id,
              installmentAmount: row.installmentAmount,
              interest: row.interest,
              mode: state.financing.amortizationMode,
              month: row.month,
              name: state.financing.name,
              termKind: row.installmentAmount === null ? 'SAC' : 'FIXED_INSTALLMENT',
            },
          ]
        : [];
    });
  }
}
