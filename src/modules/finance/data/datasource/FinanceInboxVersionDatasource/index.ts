import { Injectable } from '@nestjs/common';

import { OwnerType } from '@db/client';
import {
  FinanceInboxVersionRow,
  IFinanceInboxVersionDatasource,
} from '@finance/data/repository/datasource/IFinanceInboxVersionDatasource';
import { Database } from '@shared/infra/db/Database';

@Injectable()
export class FinanceInboxVersionDatasource implements IFinanceInboxVersionDatasource {
  constructor(private readonly db: Database) {}

  async findMany(
    owners: { owner: OwnerType; owner_id: string }[],
  ): Promise<FinanceInboxVersionRow[]> {
    if (owners.length === 0) {
      return [];
    }

    return this.db.client.financeInboxVersion.findMany({
      select: { owner: true, owner_id: true, version: true },
      where: { OR: owners },
    });
  }
}
