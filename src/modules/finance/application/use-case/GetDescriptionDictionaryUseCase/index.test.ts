import { Test } from '@nestjs/testing';

import AccountEntityFixture from '@finance/domain/entity/mocks/AccountEntity.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetDescriptionDictionaryUseCase } from './index';

// region Mocks

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'family-archived' },
  { owner: OwnerType.FAMILY, ownerId: 'family-1' },
];
const entry = {
  accountId: 'acc-1',
  categoryId: 'cat-1',
  count: 3,
  currency: 'BRL',
  description: 'Uber',
  lastUsedAt: '2026-11-20',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  score: 1.5,
  tagIds: ['tag-1'],
  type: 'EXPENSE',
};
const account = new AccountEntityFixture().withId('acc-1').build();

// endregion Mocks

const accountRepositoryMock = { findAccountsByIds: jest.fn() };
const categoryRepositoryMock = { findCategoriesByIds: jest.fn() };
const creditCardRepositoryMock = { findCreditCardsByIds: jest.fn() };
const tagRepositoryMock = { findTagsByIds: jest.fn() };
const transactionRepositoryMock = { findDescriptionDictionary: jest.fn() };

let setup: GetDescriptionDictionaryUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  transactionRepositoryMock.findDescriptionDictionary.mockResolvedValue([entry]);
  accountRepositoryMock.findAccountsByIds.mockResolvedValue([account]);
  creditCardRepositoryMock.findCreditCardsByIds.mockResolvedValue([]);
  categoryRepositoryMock.findCategoriesByIds.mockResolvedValue([{ id: 'cat-1' }]);
  tagRepositoryMock.findTagsByIds.mockResolvedValue([{ id: 'tag-1' }]);

  const module = await Test.createTestingModule({
    providers: [
      GetDescriptionDictionaryUseCase,
      { provide: 'IFinanceAccountRepository', useValue: accountRepositoryMock },
      { provide: 'IFinanceCategoryRepository', useValue: categoryRepositoryMock },
      { provide: 'IFinanceCreditCardRepository', useValue: creditCardRepositoryMock },
      { provide: 'IFinanceTagRepository', useValue: tagRepositoryMock },
      { provide: 'IFinanceTransactionRepository', useValue: transactionRepositoryMock },
    ],
  }).compile();

  setup = module.get(GetDescriptionDictionaryUseCase);
});

describe('Method execute', () => {
  it('SHOULD read the 12 months up to the end of the current month, skipping archived families', async () => {
    await setup.execute({ accessibleOwners: owners, today: '2026-11-30' });

    expect(transactionRepositoryMock.findDescriptionDictionary).toHaveBeenCalledWith({
      from: '2025-12-01',
      limit: 1000,
      owners: [owners[0], owners[2]],
      to: '2026-11-30',
      today: '2026-11-30',
    });
  });

  it('SHOULD cross the year boundary and end on the last day of February', async () => {
    await setup.execute({ accessibleOwners: owners, today: '2028-02-10' });

    expect(transactionRepositoryMock.findDescriptionDictionary).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2027-03-01', to: '2028-02-29' }),
    );
  });

  it('SHOULD return only the entities the entries reference', async () => {
    const result = await setup.execute({ accessibleOwners: owners, today: '2026-11-30' });

    expect(result.entries).toEqual([entry]);
    expect(result.accounts).toEqual([account]);
    expect(result.categories).toEqual([{ id: 'cat-1' }]);
    expect(result.tags).toEqual([{ id: 'tag-1' }]);
    expect(accountRepositoryMock.findAccountsByIds).toHaveBeenCalledWith(['acc-1']);
    expect(creditCardRepositoryMock.findCreditCardsByIds).toHaveBeenCalledWith([]);
  });

  it('SHOULD read each referenced category and tag once, by id, WITHOUT scanning the owners', async () => {
    transactionRepositoryMock.findDescriptionDictionary.mockResolvedValue([
      entry,
      { ...entry, description: 'Taxi', tagIds: ['tag-1', 'tag-2'] },
    ]);

    await setup.execute({ accessibleOwners: owners, today: '2026-11-30' });

    expect(categoryRepositoryMock.findCategoriesByIds).toHaveBeenCalledWith(['cat-1']);
    expect(tagRepositoryMock.findTagsByIds).toHaveBeenCalledWith(['tag-1', 'tag-2']);
  });

  it('SHOULD ask for no tags WHEN no entry has one', async () => {
    transactionRepositoryMock.findDescriptionDictionary.mockResolvedValue([
      { ...entry, tagIds: [] },
    ]);

    await setup.execute({ accessibleOwners: owners, today: '2026-11-30' });

    expect(tagRepositoryMock.findTagsByIds).toHaveBeenCalledWith([]);
  });

  it('SHOULD NOT read any lookup WHEN there are no entries', async () => {
    transactionRepositoryMock.findDescriptionDictionary.mockResolvedValue([]);

    const result = await setup.execute({ accessibleOwners: owners, today: '2026-11-30' });

    expect(result).toEqual({ accounts: [], cards: [], categories: [], entries: [], tags: [] });
    expect(accountRepositoryMock.findAccountsByIds).not.toHaveBeenCalled();
    expect(categoryRepositoryMock.findCategoriesByIds).not.toHaveBeenCalled();
  });
});
