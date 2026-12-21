import { ApiTokenScope } from '@api-token/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { ApiTokenMapper } from './index';

describe('ApiTokenMapper', () => {
  it('SHOULD map the snake_case row with enums and optional dates', () => {
    const createdAt = new Date('2026-12-16T12:00:00.000Z');
    const expiresAt = new Date('2027-03-16T12:00:00.000Z');
    const token = ApiTokenMapper.toDomain({
      created_at: createdAt,
      default_account_id: 'account-1',
      default_credit_card_id: null,
      expires_at: expiresAt,
      id: 'token-1',
      last_used_at: null,
      name: 'iPhone Wallet',
      owner: 'FAMILY',
      owner_id: 'family-1',
      prefix: 'Ab12',
      revoked_at: null,
      scope: 'FINANCE_INBOX_CREATE',
      token_hash: 'a'.repeat(64),
      user_id: 'user-1',
    });

    expect(token).toMatchObject({
      createdAt,
      defaultAccountId: 'account-1',
      defaultCreditCardId: null,
      expiresAt,
      id: 'token-1',
      lastUsedAt: null,
      name: 'iPhone Wallet',
      owner: OwnerType.FAMILY,
      ownerId: 'family-1',
      prefix: 'Ab12',
      revokedAt: null,
      scope: ApiTokenScope.FINANCE_INBOX_CREATE,
      tokenHash: 'a'.repeat(64),
      userId: 'user-1',
    });
  });
});
