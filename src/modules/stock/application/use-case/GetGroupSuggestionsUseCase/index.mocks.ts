import { accessibleOwners, brandRepositoryMock, build } from '@stock/application/mocks/stock.mocks';

import { GetGroupSuggestionsUseCase } from './index';

const mocks = { accessibleOwners, brands: brandRepositoryMock() };
let setup: GetGroupSuggestionsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  setup = await build(GetGroupSuggestionsUseCase, [
    { provide: 'IStockBrandRepository', useValue: mocks.brands },
  ]);
});

export { mocks, setup };
