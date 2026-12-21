import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import ApiTokenEntity from './index';

// region Mocks

const paramsMock: ApiTokenEntity = {
  createdAt: new Date('2026-12-16T12:00:00.000Z'),
  defaultAccountId: null,
  defaultCreditCardId: null,
  expiresAt: null,
  id: 'token-uuid-1',
  lastUsedAt: null,
  name: 'iPhone Wallet',
  owner: OwnerType.USER,
  ownerId: 'owner-uuid-1',
  prefix: 'Ab12',
  revokedAt: null,
  scope: ApiTokenScope.FINANCE_INBOX_CREATE,
  tokenHash: 'a'.repeat(64),
  userId: 'user-uuid-1',
};

// endregion Mocks

function setup(params: ConstructorParameters<typeof ApiTokenEntity>[0] = paramsMock) {
  return new ApiTokenEntity(params);
}

const mocks = { params: paramsMock };
const spies = {};

export { mocks, setup, spies };
