import { AccountStatus, AccountType, FinancialAccount, OwnerType } from '@db/client';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { CurrencyCode } from '@finance/domain/enum/Currency';

export interface CreateAccountDatasourceParams {
  currency: CurrencyCode;
  icon: string;
  initial_balance: number;
  ledger_balance: number;
  name: string;
  owner: OwnerType;
  owner_id: string;
  status: AccountStatus;
  type: AccountType;
}
export interface DatedSumRow {
  account_id: string;
  amount: number;
  // `YYYY-MM-DD`
  date: string;
}
export interface ExistsAccountDatasourceParams {
  owner: OwnerType;
  owner_id: string;
}
export interface FindPaidInflowsDatasourceParams {
  account_ids: string[];
  from: string;
  to: string;
}
export interface FindPaidSumsDatasourceParams {
  account_ids: string[];
  from: string;
}
export interface FindUnpaidSumsDatasourceParams {
  account_ids: string[];
  end_of_month: string;
}
export interface FindUnpaidSumsUntilDatasourceParams {
  account_ids: string[];
  to: string;
}
export interface IFinanceAccountDatasource {
  create(params: CreateAccountDatasourceParams): Promise<FinancialAccount>;
  delete(id: string): Promise<void>;
  exists(params: ExistsAccountDatasourceParams): Promise<boolean>;
  findById(id: string): Promise<FinancialAccount | null>;
  findByIds(ids: string[]): Promise<FinancialAccount[]>;
  findByOwners(owners: OwnerAccess[]): Promise<FinancialAccount[]>;
  findPaidInflows(params: FindPaidInflowsDatasourceParams): Promise<InflowSumRow[]>;
  findPaidSumsFrom(params: FindPaidSumsDatasourceParams): Promise<DatedSumRow[]>;
  findPaidTransferInflows(params: FindPaidInflowsDatasourceParams): Promise<TransferInflowRow[]>;
  findUnpaidSums(params: FindUnpaidSumsDatasourceParams): Promise<UnpaidSumsRow[]>;
  findUnpaidSumsUntil(params: FindUnpaidSumsUntilDatasourceParams): Promise<DatedSumRow[]>;
  update(params: UpdateAccountDatasourceParams): Promise<FinancialAccount>;
}
export interface InflowSumRow {
  account_id: string;
  amount: number;
}
export interface TransferInflowRow {
  account_id: string;
  amount: number;
  from_account_id: null | string;
}
export interface UnpaidSumsRow {
  account_id: string;
  due_by_end_of_month: number;
}
export interface UpdateAccountDatasourceParams {
  archived_at?: Date | null;
  clear_favorites?: boolean;
  icon?: string;
  id: string;
  name?: string;
  status?: AccountStatus;
  type?: AccountType;
}
