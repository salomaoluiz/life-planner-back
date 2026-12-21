import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

interface IApiTokenEntity {
  createdAt: Date;
  defaultAccountId?: null | string;
  defaultCreditCardId?: null | string;
  expiresAt?: Date | null;
  id: string;
  lastUsedAt?: Date | null;
  name: string;
  owner: OwnerType;
  ownerId: string;
  prefix: string;
  revokedAt?: Date | null;
  scope: ApiTokenScope;
  tokenHash: string;
  userId: string;
}

// Spec 165 FR 18-22: a scoped API token of one user targeting one owner. Only the SHA-256 hash is stored.
class ApiTokenEntity {
  createdAt: Date;
  // Spec 166 FR 12: used by an API item whose `source` matches nothing (at most one of the two).
  defaultAccountId: null | string;
  defaultCreditCardId: null | string;
  expiresAt: Date | null;
  id: string;
  lastUsedAt: Date | null;
  name: string;
  owner: OwnerType;
  ownerId: string;
  prefix: string;
  revokedAt: Date | null;
  scope: ApiTokenScope;
  tokenHash: string;
  userId: string;

  constructor(params: IApiTokenEntity) {
    this.createdAt = params.createdAt;
    this.defaultAccountId = params.defaultAccountId ?? null;
    this.defaultCreditCardId = params.defaultCreditCardId ?? null;
    this.expiresAt = params.expiresAt ?? null;
    this.id = params.id;
    this.lastUsedAt = params.lastUsedAt ?? null;
    this.name = params.name;
    this.owner = params.owner;
    this.ownerId = params.ownerId;
    this.prefix = params.prefix;
    this.revokedAt = params.revokedAt ?? null;
    this.scope = params.scope;
    this.tokenHash = params.tokenHash;
    this.userId = params.userId;
  }
}

export default ApiTokenEntity;
