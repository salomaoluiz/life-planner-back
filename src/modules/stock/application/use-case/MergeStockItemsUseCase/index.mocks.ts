import {
  accessibleOwners,
  brandRepositoryMock,
  build,
  catalogRepositoryMock,
  item,
  stockRepositoryMock,
} from '@stock/application/mocks/stock.mocks';
import { RefreshStockEmbeddingUseCase } from '@stock/application/use-case/RefreshStockEmbeddingUseCase';
import { StockUnits } from '@stock/domain/entity/StockEntity';

import { MergeStockItemsUseCase } from './index';

const mocks = {
  accessibleOwners,
  brands: brandRepositoryMock(),
  catalog: catalogRepositoryMock(),
  refresh: { execute: jest.fn() },
  stock: stockRepositoryMock(),
};
let setup: MergeStockItemsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  mocks.refresh.execute.mockResolvedValue(undefined);
  mocks.stock.findById.mockImplementation(async (id: string) =>
    item([], (f) => f.withId(id).withUnit(StockUnits.LITER)),
  );
  setup = await build(MergeStockItemsUseCase, [
    { provide: 'IStockRepository', useValue: mocks.stock },
    { provide: 'IStockBrandRepository', useValue: mocks.brands },
    { provide: 'IStockCatalogRepository', useValue: mocks.catalog },
    { provide: RefreshStockEmbeddingUseCase, useValue: mocks.refresh },
  ]);
});

export { mocks, setup };
