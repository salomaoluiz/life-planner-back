import { PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';

import { StockBrandService } from '@api/stock/v1/stockBrand.service';
import { JwtPayload } from '@shared/infra/jwt/types';

import { StockBrandController, StockGroupController } from './stockBrand.controller';

const userId = '5b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const id = '0b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const brandId = '2b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d';
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const methods = [
  'createBrand',
  'deleteBrand',
  'dismissGroup',
  'getBrandPrices',
  'getGroupSuggestions',
  'merge',
  'split',
  'updateBrand',
] as const;
const service = Object.fromEntries(
  methods.map((method) => [method, jest.fn().mockResolvedValue(result)]),
) as Record<(typeof methods)[number], jest.Mock>;
let brands: StockBrandController;
let groups: StockGroupController;

beforeEach(async () => {
  jest.clearAllMocks();

  const module = await Test.createTestingModule({
    controllers: [StockBrandController, StockGroupController],
    providers: [{ provide: StockBrandService, useValue: service }],
  }).compile();

  brands = module.get(StockBrandController);
  groups = module.get(StockGroupController);
});

it('SHOULD be served under /stock/items, version 1, the group routes under their own path', () => {
  expect(Reflect.getMetadata(PATH_METADATA, StockBrandController)).toBe('stock/items/:id');
  expect(Reflect.getMetadata(PATH_METADATA, StockGroupController)).toBe(
    'stock/items/group-suggestions',
  );
  expect(Reflect.getMetadata(VERSION_METADATA, StockBrandController)).toBe('1');
});

it('SHOULD create, update and delete a brand through the service', async () => {
  await brands.create(request, id, { name: 'Italac' } as never, { today: '2026-11-10' });
  await brands.update(request, id, brandId, { archived: true } as never, {});
  await brands.delete(request, id, brandId, {});

  expect(service.createBrand).toHaveBeenCalledWith(userId, id, { name: 'Italac' }, '2026-11-10');
  expect(service.updateBrand).toHaveBeenCalledWith(
    userId,
    id,
    brandId,
    { archived: true },
    undefined,
  );
  expect(service.deleteBrand).toHaveBeenCalledWith(userId, id, brandId, undefined);
});

it('SHOULD reject a body that does not fit (strict schemas)', async () => {
  await expect(brands.create(request, id, { name: '' } as never, {})).rejects.toThrow();
  await expect(brands.update(request, id, brandId, {} as never, {})).rejects.toThrow();
  await expect(brands.merge(request, id, { sourceItemIds: [] } as never, {})).rejects.toThrow();
  await expect(brands.split(request, id, brandId, { other: 1 } as never, {})).rejects.toThrow();
});

it('SHOULD read prices, merge and split', async () => {
  await brands.prices(request, id, { today: '2026-12-01' });
  await brands.merge(request, id, { sourceItemIds: [brandId] } as never, {});
  await brands.split(request, id, brandId, {} as never, {});

  expect(service.getBrandPrices).toHaveBeenCalledWith(userId, id, '2026-12-01');
  expect(service.merge).toHaveBeenCalledWith(userId, id, { sourceItemIds: [brandId] }, undefined);
  expect(service.split).toHaveBeenCalledWith(userId, id, brandId, {}, undefined);
});

it('SHOULD list and dismiss group suggestions for an owner', async () => {
  await groups.list(request, { ownerId: id });
  await groups.dismiss(request, 'k'.repeat(32), { ownerId: id });

  expect(service.getGroupSuggestions).toHaveBeenCalledWith(userId, id);
  expect(service.dismissGroup).toHaveBeenCalledWith(userId, id, 'k'.repeat(32));
  await expect(groups.list(request, {})).rejects.toThrow();
});
