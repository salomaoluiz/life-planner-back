import {
  accessibleOwners,
  brand,
  brandRepositoryMock,
  build,
  catalogRepositoryMock,
  item,
  stockRepositoryMock,
} from '@stock/application/mocks/stock.mocks';

import { UpdateBrandUseCase } from './index';

const mocks = {
  accessibleOwners,
  brands: brandRepositoryMock(),
  catalog: catalogRepositoryMock(),
  stock: stockRepositoryMock(),
};
let setup: UpdateBrandUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  mocks.stock.findById.mockResolvedValue(
    item([], (f) =>
      f.withBrands([
        brand('b1', { name: 'Italac' }),
        brand('b2', { description: 'Integral', name: 'Piracanjuba' }),
      ]),
    ),
  );
  mocks.stock.findByBarcode.mockResolvedValue([]);
  setup = await build(UpdateBrandUseCase, [
    { provide: 'IStockRepository', useValue: mocks.stock },
    { provide: 'IStockBrandRepository', useValue: mocks.brands },
    { provide: 'IStockCatalogRepository', useValue: mocks.catalog },
  ]);
});

export { mocks, setup };
