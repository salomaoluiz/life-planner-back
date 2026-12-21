import { ApiToken, ApiTokenScope, OwnerType } from '@db/client';

export interface CreateApiTokenDatasourceParams {
  default_account_id?: null | string;
  default_credit_card_id?: null | string;
  expires_at: Date | null;
  name: string;
  owner: OwnerType;
  owner_id: string;
  prefix: string;
  scope: ApiTokenScope;
  token_hash: string;
  user_id: string;
}
export interface IApiTokenDatasource {
  // Spec 165 FR 19: active = not revoked and not expired at `now`.
  countActive(user_id: string, now: Date): Promise<number>;
  create(params: CreateApiTokenDatasourceParams): Promise<ApiToken>;
  // Family deletion: tokens targeting the owner; returns the rows deleted.
  deleteByOwner(owner: OwnerType, owner_id: string): Promise<number>;
  findByHash(token_hash: string): Promise<ApiToken | null>;
  findById(id: string): Promise<ApiToken | null>;
  findByUser(user_id: string): Promise<ApiToken[]>;
  // Spec 166 FR 12: only the token of that user (and not revoked); null otherwise.
  update(
    id: string,
    user_id: string,
    params: UpdateApiTokenDatasourceParams,
  ): Promise<ApiToken | null>;
  // FR 22: only the token of that user; null when missing or owned by someone else. Idempotent.
  revoke(id: string, user_id: string, now: Date): Promise<ApiToken | null>;
  // FR 21: updates `last_used_at` only when it is null or older than `older_than`.
  touchLastUsed(id: string, now: Date, older_than: Date): Promise<number>;
}
export interface UpdateApiTokenDatasourceParams {
  default_account_id?: null | string;
  default_credit_card_id?: null | string;
  name?: string;
}
