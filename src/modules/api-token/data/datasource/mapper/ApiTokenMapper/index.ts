import ApiTokenEntity from '@api-token/domain/entity/ApiTokenEntity';
import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export type ApiTokenRow = {
  created_at: Date;
  default_account_id: null | string;
  default_credit_card_id: null | string;
  expires_at: Date | null;
  id: string;
  last_used_at: Date | null;
  name: string;
  owner: string;
  owner_id: string;
  prefix: string;
  revoked_at: Date | null;
  scope: string;
  token_hash: string;
  user_id: string;
};

// Spec 165 FR 18: snake_case row -> entity. The hash stays in the entity (needed only to find the token by hash).
export class ApiTokenMapper {
  static toDomain(raw: ApiTokenRow): ApiTokenEntity {
    return new ApiTokenEntity({
      createdAt: raw.created_at,
      defaultAccountId: raw.default_account_id,
      defaultCreditCardId: raw.default_credit_card_id,
      expiresAt: raw.expires_at,
      id: raw.id,
      lastUsedAt: raw.last_used_at,
      name: raw.name,
      owner: OwnerType[raw.owner as keyof typeof OwnerType],
      ownerId: raw.owner_id,
      prefix: raw.prefix,
      revokedAt: raw.revoked_at,
      scope: ApiTokenScope[raw.scope as keyof typeof ApiTokenScope],
      tokenHash: raw.token_hash,
      userId: raw.user_id,
    });
  }
}
