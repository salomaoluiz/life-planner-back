import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import FinanceInboxItemEntity from './index';

// region Mocks

const paramsMock: FinanceInboxItemEntity = {
  accountId: null,
  amount: 1234,
  assetId: null,
  categoryId: null,
  createdAt: new Date('2026-12-16T15:02:11.000Z'),
  createdBy: null,
  creditCardId: 'card-uuid-1',
  currency: 'BRL' as const,
  date: '2026-12-16',
  dedupKey: null,
  description: 'Bakery',
  discardedAmount: null,
  discardedAt: null,
  discardedBy: null,
  financingId: null,
  goalId: null,
  id: 'inbox-item-uuid-1',
  kind: FinanceInboxKind.EXPENSE,
  missingFxCount: 0,
  month: null,
  owner: OwnerType.USER,
  ownerId: 'owner-uuid-1',
  recordedAt: null,
  recordedBy: null,
  source: FinanceInboxSource.API,
  sourceText: 'Blue card',
  status: FinanceInboxStatus.OPEN,
  toAccountId: null,
  tokenId: 'token-uuid-1',
  tokenName: 'iPhone Wallet',
  transactionId: null,
  updatedAt: new Date('2026-12-16T15:02:11.000Z'),
};

// endregion Mocks

function setup(params: ConstructorParameters<typeof FinanceInboxItemEntity>[0] = paramsMock) {
  return new FinanceInboxItemEntity(params);
}

const mocks = { params: paramsMock };
const spies = {};

export { mocks, setup, spies };
