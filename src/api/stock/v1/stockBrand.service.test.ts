import { Test } from '@nestjs/testing';

import { StockBrandService } from '@api/stock/v1/stockBrand.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { brand, day, item, lot } from '@stock/application/mocks/stock.mocks';
import { toStockItemView } from '@stock/application/service/StockView';
import { CreateBrandUseCase } from '@stock/application/use-case/CreateBrandUseCase';
import { DeleteBrandUseCase } from '@stock/application/use-case/DeleteBrandUseCase';
import { DismissGroupSuggestionUseCase } from '@stock/application/use-case/DismissGroupSuggestionUseCase';
import { GetBrandPricesUseCase } from '@stock/application/use-case/GetBrandPricesUseCase';
import { GetGroupSuggestionsUseCase } from '@stock/application/use-case/GetGroupSuggestionsUseCase';
import { MergeStockItemsUseCase } from '@stock/application/use-case/MergeStockItemsUseCase';
import { SplitStockBrandUseCase } from '@stock/application/use-case/SplitStockBrandUseCase';
import { UpdateBrandUseCase } from '@stock/application/use-case/UpdateBrandUseCase';

const userId = 'user-id';
const uses = {
  createBrand: CreateBrandUseCase,
  deleteBrand: DeleteBrandUseCase,
  dismissGroup: DismissGroupSuggestionUseCase,
  getBrandPrices: GetBrandPricesUseCase,
  getGroupSuggestions: GetGroupSuggestionsUseCase,
  merge: MergeStockItemsUseCase,
  split: SplitStockBrandUseCase,
  updateBrand: UpdateBrandUseCase,
};
const mocks = Object.fromEntries(
  Object.keys(uses).map((key) => [key, { execute: jest.fn() }]),
) as Record<keyof typeof uses, { execute: jest.Mock }>;
const access = { execute: jest.fn() };
const view = toStockItemView(
  item([lot('l1', 2, { brandId: 'b1', openedAt: day('2026-11-01') })], (f) =>
    f.withBrands([brand('b1', { barcodes: ['7891000100103'], quantity: 2 })]),
  ),
  day('2026-11-10'),
  { categories: [], locations: [], shoppingLists: [] },
);
let setup: StockBrandService;

beforeEach(async () => {
  jest.clearAllMocks();
  access.execute.mockResolvedValue([{ archived: true, familyId: 'family-1', name: 'Casa' }]);

  const module = await Test.createTestingModule({
    providers: [
      StockBrandService,
      { provide: GetUserFamilyAccessUseCase, useValue: access },
      ...Object.entries(uses).map(([key, token]) => ({
        provide: token,
        useValue: mocks[key as keyof typeof uses],
      })),
    ],
  }).compile();

  setup = module.get(StockBrandService);
});

const owners = [
  { owner: 'USER', ownerId: userId },
  { archived: true, owner: 'FAMILY', ownerId: 'family-1' },
];

describe('brand writes', () => {
  it.each([
    [
      'createBrand',
      async () => setup.createBrand(userId, 'item', { name: 'Italac' }, '2026-11-10'),
    ],
    [
      'updateBrand',
      async () => setup.updateBrand(userId, 'item', 'b1', { archived: true }, '2026-11-10'),
    ],
    ['deleteBrand', async () => setup.deleteBrand(userId, 'item', 'b1', '2026-11-10')],
  ] as const)(
    'SHOULD run %s with the accessible owners AND output the detail with brands',
    async (key, call) => {
      mocks[key].execute.mockResolvedValue(view);

      const output = await call();

      expect(mocks[key].execute).toHaveBeenCalledWith(
        expect.objectContaining({ accessibleOwners: owners, itemId: 'item', userId }),
      );
      expect(output.brands[0]).toMatchObject({
        barcodes: ['7891000100103'],
        id: 'b1',
        quantity: 2,
      });
      expect(output.lots[0].brandId).toBe('b1');
      expect(output.nextLot).toMatchObject({ brandId: 'b1', lotId: 'l1', openedAt: '2026-11-01' });
    },
  );
});

describe('prices and groups', () => {
  it('SHOULD output the prices with days as YYYY-MM-DD', async () => {
    const point = { date: day('2026-11-20'), unitPriceCents: 429 };

    mocks.getBrandPrices.execute.mockResolvedValue({
      brands: [
        {
          brandId: 'b1',
          cheapest: true,
          lastPurchaseDate: day('2026-11-20'),
          markets: [{ latest: point, marketId: 'm', marketName: 'A', series: [point] }],
          series: [point],
        },
        { brandId: 'b2', cheapest: false, markets: [], series: [] },
      ],
    });

    const output = await setup.getBrandPrices(userId, 'item', '2026-12-01');

    expect(output.brands[0]).toMatchObject({
      cheapest: true,
      lastPurchaseDate: '2026-11-20',
      markets: [{ latest: { date: '2026-11-20', unitPriceCents: 429 } }],
    });
    expect(output.brands[1].lastPurchaseDate).toBeNull();
  });

  it('SHOULD output the group suggestions with nulls for absent quantities AND dismiss by key', async () => {
    mocks.getGroupSuggestions.execute.mockResolvedValue([
      {
        items: [{ id: '1', name: 'Leite', quantity: 1, unit: 'liter' }],
        key: 'k',
        suggestedName: 'Leite',
      },
    ]);

    const output = await setup.getGroupSuggestions(userId, 'u');

    expect(output.groups[0]).toMatchObject({
      idealQuantity: null,
      items: [{ idealQuantity: null, minQuantity: null }],
      key: 'k',
      sumMinQuantity: null,
    });

    await setup.dismissGroup(userId, 'u', 'k');
    expect(mocks.dismissGroup.execute).toHaveBeenCalledWith({
      accessibleOwners: owners,
      key: 'k',
      ownerId: 'u',
    });
  });
});

describe('merge and split', () => {
  it('SHOULD output the merged item', async () => {
    mocks.merge.execute.mockResolvedValue(view);

    const output = await setup.merge(userId, 'target', { sourceItemIds: ['s'] }, '2026-11-10');

    expect(mocks.merge.execute).toHaveBeenCalledWith(
      expect.objectContaining({ sourceItemIds: ['s'], targetItemId: 'target', userId }),
    );
    expect(output.id).toBe('item');
  });

  it('SHOULD output both items of a split', async () => {
    mocks.split.execute.mockResolvedValue({ created: view, source: view });

    const output = await setup.split(userId, 'item', 'b1', { name: 'Leite Italac' });

    expect(mocks.split.execute).toHaveBeenCalledWith(
      expect.objectContaining({ brandId: 'b1', itemId: 'item', name: 'Leite Italac' }),
    );
    expect(output.created.id).toBe('item');
    expect(output.source.brands).toHaveLength(1);
  });
});
