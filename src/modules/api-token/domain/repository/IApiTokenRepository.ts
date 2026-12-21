import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface CreateTokenRepositoryParams {
  defaultAccountId?: null | string;
  defaultCreditCardId?: null | string;
  expiresAt: Date | null;
  name: string;
  owner: OwnerType;
  ownerId: string;
  prefix: string;
  scope: ApiTokenScope;
  tokenHash: string;
  userId: string;
}
export interface UpdateTokenRepositoryParams {
  defaultAccountId?: null | string;
  defaultCreditCardId?: null | string;
  name?: string;
}

// Spec 165 FR 18-22: scoped API tokens. Only the hash is ever stored or read back by `token_hash`.
export type IApiTokenRepository = {
  // FR 19: max 10 active (not revoked, not expired) tokens per user.
  countActiveTokensByUser(userId: string, now: Date): Promise<number>;
  createToken(params: CreateTokenRepositoryParams): Promise<ApiTokenEntity>;
  // Family deletion (and account purge for tokens owned by the user); idempotent. Returns rows deleted.
  deleteTokensByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  findTokenByHash(tokenHash: string): Promise<ApiTokenEntity | undefined>;
  findTokenById(id: string): Promise<ApiTokenEntity | undefined>;
  findTokensByUser(userId: string): Promise<ApiTokenEntity[]>;
  // FR 22: revoke only the token of that user; undefined when missing or owned by someone else.
  revokeToken(id: string, userId: string, now: Date): Promise<ApiTokenEntity | undefined>;
  // Spec 166 FR 12: name and default destination of an active token of that user; undefined when missing/revoked.
  updateToken(
    id: string,
    userId: string,
    params: UpdateTokenRepositoryParams,
  ): Promise<ApiTokenEntity | undefined>;
  // FR 21: updates `last_used_at` only when it is null or older than `olderThan` (at most once per minute).
  touchLastUsed(id: string, now: Date, olderThan: Date): Promise<void>;
};
