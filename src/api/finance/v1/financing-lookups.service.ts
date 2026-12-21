import { Injectable } from '@nestjs/common';

import { TransactionLookups } from '@api/finance/v1/dto/transaction.dto';
import { GetFinancingLookupsUseCase } from '@finance/application/use-case/GetFinancingLookupsUseCase';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import TransactionEntity from '@finance/domain/entity/TransactionEntity';

// Spec 167 FR 25: adds `lookups.financings` for the rows that pay a financing. One extra read, and only when a row
// has a `financingId`; a financing the caller cannot read is left out.
@Injectable()
export class FinancingLookupsService {
  constructor(private readonly getFinancingLookupsUseCase: GetFinancingLookupsUseCase) {}

  async attach(
    accessibleOwners: OwnerAccess[],
    rows: TransactionEntity[],
    lookups: TransactionLookups,
  ): Promise<TransactionLookups> {
    const ids = rows.map((row) => row.financingId).filter((id): id is string => id !== null);

    if (ids.length === 0) {
      return lookups;
    }

    const financings = await this.getFinancingLookupsUseCase.execute({ accessibleOwners, ids });

    return {
      ...lookups,
      financings: Object.fromEntries(
        financings.map((financing) => [
          financing.id,
          {
            color: financing.color ?? undefined,
            icon: financing.icon ?? undefined,
            name: financing.name,
          },
        ]),
      ),
    };
  }
}
