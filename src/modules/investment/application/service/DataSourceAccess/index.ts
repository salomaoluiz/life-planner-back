import { ForbiddenException, Inject, Injectable } from '@nestjs/common';

import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import { IInvestmentRepository } from '@investment/domain/repository';

// Spec 132 section 4: the data sources are global, but only an investor (a user who can read at least one ACTIVE
// investment asset, archived families included as read) sees them.
@Injectable()
export class DataSourceAccess {
  constructor(
    @Inject('IInvestmentRepository') private readonly investments: IInvestmentRepository,
  ) {}

  async assertInvestor(owners: OwnerAccess[]): Promise<void> {
    const assets = await this.investments.findAssetsByOwners(owners, InvestmentAssetStatus.ACTIVE);

    if (assets.length === 0) {
      throw new ForbiddenException();
    }
  }
}
