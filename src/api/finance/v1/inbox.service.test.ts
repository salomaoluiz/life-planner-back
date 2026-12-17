import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';

import { toInboxItemOutput } from './inbox.service';
import { mocks, setup } from './inbox.service.mocks';

describe('findAll', () => {
  it('SHOULD resolve the owners, list the OPEN items AND map the API shape with the count', async () => {
    const result = await setup.findAll(mocks.userId, ['owner-1']);

    expect(mocks.financeAccessService.resolve).toHaveBeenCalledWith(mocks.userId);
    expect(mocks.getInboxItemsUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      ownerIds: ['owner-1'],
    });
    expect(result).toEqual({ count: 1, items: [mocks.itemApi] });
  });

  it('SHOULD expose the null source fields AND the reinvestment month in the output', () => {
    const reinvestment = new FinanceInboxItemEntity({
      amount: 5000,
      createdAt: new Date('2026-12-31T12:00:00.000Z'),
      date: '2026-12-31',
      description: 'Reinvestment Dec 2026',
      id: 'inbox-2',
      kind: mocks.item.kind,
      month: '2026-12-01',
      owner: mocks.item.owner,
      ownerId: mocks.item.ownerId,
      source: mocks.item.source,
      updatedAt: new Date('2026-12-31T12:00:00.000Z'),
    });

    expect(toInboxItemOutput(reinvestment)).toMatchObject({
      accountId: null,
      categoryId: null,
      createdAt: '2026-12-31T12:00:00.000Z',
      creditCardId: null,
      month: '2026-12-01',
      sourceText: null,
      tokenName: null,
    });
  });
});

describe('count', () => {
  it('SHOULD return the count of the readable owners', async () => {
    expect(await setup.count(mocks.userId)).toEqual({ count: 1 });
    expect(mocks.getInboxCountUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      ownerIds: undefined,
    });
  });
});

describe('discard / restore', () => {
  it('SHOULD discard the item for the caller AND map the result', async () => {
    const result = await setup.discard(mocks.userId, mocks.item.id);

    expect(mocks.discardInboxItemUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: mocks.item.id,
      userId: mocks.userId,
    });
    expect(result).toEqual(mocks.itemApi);
  });

  it('SHOULD restore the item AND map the result', async () => {
    const result = await setup.restore(mocks.userId, mocks.item.id);

    expect(mocks.restoreInboxItemUseCase.execute).toHaveBeenCalledWith({
      accessibleOwners: mocks.accessibleOwners,
      id: mocks.item.id,
    });
    expect(result).toEqual(mocks.itemApi);
  });
});
