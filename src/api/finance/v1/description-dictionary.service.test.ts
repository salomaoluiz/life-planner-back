import { Test } from '@nestjs/testing';

import { DescriptionDictionaryService } from '@api/finance/v1/description-dictionary.service';
import { DescriptionDictionaryApiSchema } from '@api/finance/v1/dto/description-dictionary.dto';
import { FinanceAccessService } from '@api/finance/v1/finance-access.service';
import { GetDescriptionDictionaryUseCase } from '@finance/application/use-case/GetDescriptionDictionaryUseCase';
import { TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const ids = {
  account: '6f1c2b9e-1d2a-4c55-9a7e-0b8e3c1f2a10',
  category: '6f1c2b9e-1d2a-4c55-9a7e-0b8e3c1f2a11',
  owner: '6f1c2b9e-1d2a-4c55-9a7e-0b8e3c1f2a12',
  tag: '6f1c2b9e-1d2a-4c55-9a7e-0b8e3c1f2a13',
};
const entry = {
  accountId: ids.account,
  categoryId: ids.category,
  count: 4,
  creditCardId: undefined,
  currency: 'BRL',
  description: 'Netflix',
  fixedAmount: 5590,
  lastUsedAt: '2026-11-20',
  owner: OwnerType.USER,
  ownerId: ids.owner,
  score: 2.5,
  tagIds: [ids.tag],
  type: TransactionType.EXPENSE,
};
const useCaseMock = { execute: jest.fn() };

async function build() {
  const module = await Test.createTestingModule({
    providers: [
      DescriptionDictionaryService,
      {
        provide: FinanceAccessService,
        useValue: { resolve: jest.fn().mockResolvedValue(accessibleOwners) },
      },
      { provide: GetDescriptionDictionaryUseCase, useValue: useCaseMock },
    ],
  }).compile();

  return module.get(DescriptionDictionaryService);
}

beforeEach(() => {
  useCaseMock.execute.mockResolvedValue({
    accounts: [
      { currency: 'BRL', id: ids.account, name: 'Nubank', ownerId: ids.owner, status: 'ACTIVE' },
    ],
    cards: [],
    categories: [
      {
        icon: 'film',
        iconColor: '#fff',
        id: ids.category,
        name: 'Streaming',
        scopes: [{ owner: OwnerType.USER, ownerId: ids.owner }],
        status: 'ACTIVE',
        type: TransactionType.EXPENSE,
      },
    ],
    entries: [entry],
    tags: [{ id: ids.tag, name: 'casa' }],
  });
});

it('SHOULD map the entries to the short keys and build each lookup once', async () => {
  const result = await (await build()).get('user-1', '2026-11-30');

  expect(useCaseMock.execute).toHaveBeenCalledWith({ accessibleOwners, today: '2026-11-30' });
  expect(result.version).toBe(1);
  expect(result.entries).toEqual([
    {
      a: ids.account,
      c: undefined,
      cur: 'BRL',
      d: 'Netflix',
      f: 5590,
      g: [ids.tag],
      k: ids.category,
      n: 4,
      o: ids.owner,
      s: 2.5,
      t: 'EXPENSE',
      u: '2026-11-20',
    },
  ]);
  expect(result.lookups.categories[ids.category]).toEqual({
    color: '#fff',
    icon: 'film',
    name: 'Streaming',
    scope: [ids.owner],
    status: 'ACTIVE',
    type: 'EXPENSE',
  });
  expect(result.lookups.tags[ids.tag]).toEqual({ name: 'casa' });
});

it('SHOULD omit the tag ids of an entry without tags and match the output schema', async () => {
  useCaseMock.execute.mockResolvedValueOnce({
    ...(await useCaseMock.execute()),
    entries: [{ ...entry, fixedAmount: undefined, tagIds: [] }],
  });
  const result = await (await build()).get('user-1', '2026-11-30');

  expect(result.entries[0].g).toBeUndefined();
  expect(DescriptionDictionaryApiSchema.safeParse(JSON.parse(JSON.stringify(result))).success).toBe(
    true,
  );
});
