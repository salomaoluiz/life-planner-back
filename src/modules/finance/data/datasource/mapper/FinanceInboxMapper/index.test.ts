import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FinanceInboxItemRow, FinanceInboxMapper } from './index';

const row: FinanceInboxItemRow = {
  account_id: 'account-1',
  amount: 1234,
  category_id: 'category-1',
  created_at: new Date('2026-12-16T15:02:11.000Z'),
  created_by: 'user-1',
  credit_card_id: 'card-1',
  currency: 'BRL',
  date: new Date('2026-12-16T00:00:00.000Z'),
  dedup_key: 'dedup-1',
  description: 'Bakery',
  discarded_amount: null,
  discarded_at: null,
  discarded_by: null,
  id: 'inbox-1',
  kind: 'EXPENSE',
  missing_fx_count: 2,
  month: new Date('2026-12-01T00:00:00.000Z'),
  owner: 'USER',
  owner_id: 'user-1',
  recorded_at: null,
  recorded_by: null,
  source: 'API',
  source_text: 'Blue card',
  status: 'OPEN',
  token: { name: 'iPhone Wallet' },
  token_id: 'token-1',
  transaction_id: null,
  updated_at: new Date('2026-12-16T15:02:11.000Z'),
};

describe('FinanceInboxMapper', () => {
  it('SHOULD map the row to the entity with calendar dates, enums AND the joined token name', () => {
    const entity = FinanceInboxMapper.toDomain(row);

    expect(entity).toMatchObject({
      accountId: 'account-1',
      amount: 1234,
      categoryId: 'category-1',
      createdBy: 'user-1',
      creditCardId: 'card-1',
      currency: 'BRL',
      date: '2026-12-16',
      dedupKey: 'dedup-1',
      description: 'Bakery',
      id: 'inbox-1',
      kind: FinanceInboxKind.EXPENSE,
      missingFxCount: 2,
      month: '2026-12-01',
      owner: OwnerType.USER,
      ownerId: 'user-1',
      source: FinanceInboxSource.API,
      sourceText: 'Blue card',
      status: FinanceInboxStatus.OPEN,
      tokenId: 'token-1',
      tokenName: 'iPhone Wallet',
      transactionId: null,
    });
  });

  it('SHOULD map a null month AND a missing token join', () => {
    const entity = FinanceInboxMapper.toDomain({ ...row, month: null, token: null });

    expect(entity.month).toBeNull();
    expect(entity.tokenName).toBeNull();
  });

  it('SHOULD map a REINVESTMENT DISCARDED item with its discard fields', () => {
    const entity = FinanceInboxMapper.toDomain({
      ...row,
      discarded_amount: 5000,
      discarded_at: new Date('2026-12-20T10:00:00.000Z'),
      discarded_by: 'user-1',
      kind: 'INCOME',
      source: 'REINVESTMENT',
      status: 'DISCARDED',
    });

    expect(entity).toMatchObject({
      discardedAmount: 5000,
      discardedAt: new Date('2026-12-20T10:00:00.000Z'),
      discardedBy: 'user-1',
      kind: FinanceInboxKind.INCOME,
      source: FinanceInboxSource.REINVESTMENT,
      status: FinanceInboxStatus.DISCARDED,
    });
  });

  it('SHOULD map the goal, the destination account and the asset of a GOAL item (spec 168)', () => {
    const entity = FinanceInboxMapper.toDomain({
      ...row,
      asset_id: 'asset-1',
      goal_id: 'goal-1',
      kind: 'CONTRIBUTION',
      source: 'GOAL',
      to_account_id: 'account-2',
    });

    expect(entity).toMatchObject({
      assetId: 'asset-1',
      goalId: 'goal-1',
      kind: FinanceInboxKind.CONTRIBUTION,
      source: FinanceInboxSource.GOAL,
      toAccountId: 'account-2',
    });
  });
});
