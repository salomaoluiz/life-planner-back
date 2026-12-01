import {
  accessibleOwners,
  brand,
  brandRepositoryMock,
  build,
  catalogRepositoryMock,
  item,
  stockRepositoryMock,
} from '@stock/application/mocks/stock.mocks';

import { CreateBrandUseCase } from './index';

const mocks = {
  accessibleOwners,
  brands: brandRepositoryMock(),
  catalog: catalogRepositoryMock(),
  stock: stockRepositoryMock(),
};
let setup: CreateBrandUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  mocks.stock.findById.mockResolvedValue(
    item([], (f) => f.withBrands([brand('b1', { name: 'Italac' })])),
  );
  mocks.stock.findByBarcode.mockResolvedValue([]);
  setup = await build(CreateBrandUseCase, [
    { provide: 'IStockRepository', useValue: mocks.stock },
    { provide: 'IStockBrandRepository', useValue: mocks.brands },
    { provide: 'IStockCatalogRepository', useValue: mocks.catalog },
  ]);
});

export { mocks, setup };
