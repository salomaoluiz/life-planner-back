import { Inject } from '@nestjs/common';
import { z } from 'zod';

import { AccessibleOwnersSchema } from '@finance/application/dto/FinanceCommon';
import { hasOwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { FinancingLookup, IFinanceFinancingRepository } from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

const GetFinancingLookupsSchema = z.object({
  accessibleOwners: AccessibleOwnersSchema,
  ids: z.array(z.string().min(1)),
});
export type GetFinancingLookupsInput = z.input<typeof GetFinancingLookupsSchema>;

// Spec 167 FR 25: `lookups.financings` of the payment rows of a list; a financing the caller cannot read is left out.
export class GetFinancingLookupsUseCase implements UseCaseWithParams<
  GetFinancingLookupsInput,
  FinancingLookup[]
> {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
  ) {}

  async execute(params: GetFinancingLookupsInput): Promise<FinancingLookup[]> {
    const input = validate(GetFinancingLookupsSchema, params);
    const rows = await this.financingRepository.findFinancingLookups([...new Set(input.ids)]);

    return rows.filter((row) => hasOwnerAccess(input.accessibleOwners, row));
  }
}
