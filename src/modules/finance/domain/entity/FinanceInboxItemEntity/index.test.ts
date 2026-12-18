import FinanceInboxItemEntity from './index';
import { mocks, setup } from './index.mocks';

describe('FinanceInboxItemEntity', () => {
  it('SHOULD create an instance of FinanceInboxItemEntity with correct properties', () => {
    const result = setup();

    expect(result).toBeInstanceOf(FinanceInboxItemEntity);
    expect(result).toEqual(mocks.params);
  });

  it('SHOULD fill the defaults WHEN optional fields are not given', () => {
    const result = setup({
      amount: 5000,
      createdAt: mocks.params.createdAt,
      date: '2026-12-31',
      description: 'Reinvestment Dec 2026',
      id: 'inbox-item-uuid-2',
      kind: mocks.params.kind,
      owner: mocks.params.owner,
      ownerId: mocks.params.ownerId,
      source: mocks.params.source,
      updatedAt: mocks.params.updatedAt,
    });

    expect(result).toMatchObject({
      accountId: null,
      categoryId: null,
      createdBy: null,
      creditCardId: null,
      currency: 'BRL',
      dedupKey: null,
      discardedAmount: null,
      discardedAt: null,
      missingFxCount: 0,
      month: null,
      recordedAt: null,
      sourceText: null,
      status: 'OPEN',
      tokenId: null,
      tokenName: null,
      transactionId: null,
    });
  });
});
