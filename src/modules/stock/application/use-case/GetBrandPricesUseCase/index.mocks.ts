import {
  accessibleOwners,
  brand,
  brandRepositoryMock,
  build,
  item,
  stockRepositoryMock,
} from '@stock/application/mocks/stock.mocks';

import { GetBrandPricesUseCase } from './index';

const mocks = { accessibleOwners, brands: brandRepositoryMock(), stock: stockRepositoryMock() };
let setup: GetBrandPricesUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  mocks.brands.findPricePoints.mockResolvedValue([]);
  mocks.brands.findLastPurchaseDates.mockResolvedValue(new Map());
  mocks.stock.findById.mockResolvedValue(
    item([], (f) =>
      f.withBrands([brand('b1'), brand('b2'), brand('old', { archivedAt: new Date() })]),
    ),
  );
  setup = await build(GetBrandPricesUseCase, [
    { provide: 'IStockRepository', useValue: mocks.stock },
    { provide: 'IStockBrandRepository', useValue: mocks.brands },
  ]);
});

export { mocks, setup };
