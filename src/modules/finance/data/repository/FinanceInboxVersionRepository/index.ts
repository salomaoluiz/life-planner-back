import { Inject, Injectable } from '@nestjs/common';

import { IFinanceInboxVersionDatasource } from '@finance/data/repository/datasource/IFinanceInboxVersionDatasource';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { IInboxVersionRepository } from '@finance/domain/repository';

@Injectable()
export class FinanceInboxVersionRepository implements IInboxVersionRepository {
  constructor(
    @Inject('IFinanceInboxVersionDatasource')
    private readonly inboxVersionDatasource: IFinanceInboxVersionDatasource,
  ) {}

  async findVersions(owners: OwnerAccess[]): Promise<number[]> {
    const rows = await this.inboxVersionDatasource.findMany(
      owners.map((access) => ({ owner: access.owner, owner_id: access.ownerId })),
    );
    const byKey = new Map(rows.map((row) => [`${row.owner}:${row.owner_id}`, Number(row.version)]));

    return owners.map((access) => byKey.get(`${access.owner}:${access.ownerId}`) ?? 0);
  }
}
