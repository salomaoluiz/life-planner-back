import { OwnerType } from '@db/client';

export interface FinanceInboxVersionRow {
  owner: OwnerType;
  owner_id: string;
  version: bigint;
}
export interface IFinanceInboxVersionDatasource {
  // One query for all the owners.
  findMany(owners: { owner: OwnerType; owner_id: string }[]): Promise<FinanceInboxVersionRow[]>;
}
