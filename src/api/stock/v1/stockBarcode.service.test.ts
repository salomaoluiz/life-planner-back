import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { item, lot } from '@stock/application/mocks/stock.mocks';
import { toStockItemView } from '@stock/application/service/StockView';

import { StockBarcodeService } from './stockBarcode.service';

const userId = 'user-id';
const families = [
  { archived: false, familyId: 'family-1', name: 'Casa' },
  { archived: true, familyId: 'family-2', name: 'Antiga' },
];
const find = jest.fn();
const access = jest.fn();
const usage = jest.fn();
const suggest = jest.fn();
const similar = jest.fn();
const service = new StockBarcodeService(
  { execute: find } as never,
  { execute: usage } as never,
  { execute: access } as never,
  { execute: suggest } as never,
  { execute: similar } as never,
);
const emptyCatalog = { categories: [], locations: [], shoppingLists: [] };

function view(ownerId: string, owner: OwnerType) {
  return toStockItemView(
    item([lot('l', 2)], (f) => f.withOwner(owner).withOwnerId(ownerId)),
    new Date('2026-11-10T00:00:00.000Z'),
    emptyCatalog,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  access.mockResolvedValue(families);
});

it('SHOULD look the code up in the user AND every family, archived included', async () => {
  find.mockResolvedValue({ code: '123', matches: [] });

  const result = await service.findByBarcode(userId, '123');

  expect(find).toHaveBeenCalledWith({
    accessibleOwners: [
      { owner: OwnerType.USER, ownerId: userId },
      { archived: false, owner: OwnerType.FAMILY, ownerId: 'family-1' },
      { archived: true, owner: OwnerType.FAMILY, ownerId: 'family-2' },
    ],
    code: '123',
    today: undefined,
  });
  expect(result).toEqual({ code: '123', matches: [] });
});

it('SHOULD name the owner of each match AND flag archived families as read-only', async () => {
  find.mockResolvedValue({
    code: '123',
    matches: [
      { brandId: 'b1', view: view(userId, OwnerType.USER) },
      { brandId: 'b2', view: view('family-1', OwnerType.FAMILY) },
      { brandId: 'b3', view: view('family-2', OwnerType.FAMILY) },
    ],
  });

  const { matches } = await service.findByBarcode(userId, '123');

  expect(matches.map(({ ownerName, readOnly }) => [ownerName, readOnly])).toEqual([
    ['Pessoal', false],
    ['Casa', false],
    ['Antiga', true],
  ]);
  expect(matches.map(({ brandId }) => brandId)).toEqual(['b1', 'b2', 'b3']);
});

it('SHOULD suggest with every accessible owner so the use case checks the target', async () => {
  suggest.mockResolvedValue({ fields: {}, notice: 'NOT_FOUND', sources: {} });

  await service.suggest(userId, { barcode: '123', owner: OwnerType.USER, ownerId: userId });

  expect(suggest).toHaveBeenCalledWith({
    accessibleOwners: expect.arrayContaining([{ owner: OwnerType.USER, ownerId: userId }]),
    barcode: '123',
    owner: OwnerType.USER,
    ownerId: userId,
    userId,
  });
});

it('SHOULD add up to 3 similar items of the same unit to a barcode suggestion (spec 133 FR 21)', async () => {
  suggest.mockResolvedValue({
    fields: { description: 'Leite UHT Integral 1 L', unit: 'liter' },
    notice: null,
    sources: {},
  });
  similar.mockResolvedValue([
    { description: 'Leite', id: 'i1', unit: 'liter' },
    { description: 'Leite em pó', id: 'i2', unit: 'kilogram' },
  ]);

  const result = await service.suggest(userId, {
    barcode: '123',
    owner: OwnerType.USER,
    ownerId: userId,
  });

  expect(similar).toHaveBeenCalledWith(
    expect.objectContaining({ ownerId: userId, q: 'Leite UHT Integral 1 L' }),
  );
  expect(result).toMatchObject({
    similarItems: [{ description: 'Leite', id: 'i1', unit: 'liter' }],
  });
});

it('SHOULD NOT look for similar items for a name search', async () => {
  suggest.mockResolvedValue({ fields: { description: 'Leite' }, notice: null, sources: {} });

  const result = await service.suggest(userId, {
    name: 'Leite',
    owner: OwnerType.USER,
    ownerId: userId,
  });

  expect(similar).not.toHaveBeenCalled();
  expect(result).not.toHaveProperty('similarItems');
});

it('SHOULD read the usage of the user', async () => {
  usage.mockResolvedValue({ light: { limit: 50, used: 1 } });

  expect(await service.getUsage(userId)).toEqual({ light: { limit: 50, used: 1 } });
  expect(usage).toHaveBeenCalledWith({ userId });
});
