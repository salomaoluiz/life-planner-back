import {
  accessibleOwners,
  brand,
  brandRepositoryMock,
  build,
  catalogRepositoryMock,
  item,
  stockRepositoryMock,
} from '@stock/application/mocks/stock.mocks';

import { DeleteBrandUseCase } from './index';

const mocks = {
  accessibleOwners,
  brands: brandRepositoryMock(),
  catalog: catalogRepositoryMock(),
  stock: stockRepositoryMock(),
};
let setup: DeleteBrandUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  mocks.stock.findById.mockResolvedValue(item([], (f) => f.withBrands([brand('b1'), brand('b2')])));
  setup = await build(DeleteBrandUseCase, [
    { provide: 'IStockRepository', useValue: mocks.stock },
    { provide: 'IStockBrandRepository', useValue: mocks.brands },
    { provide: 'IStockCatalogRepository', useValue: mocks.catalog },
  ]);
});

export { mocks, setup };
