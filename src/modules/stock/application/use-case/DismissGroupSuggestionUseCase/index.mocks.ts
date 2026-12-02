import {
  accessibleOwners,
  archivedOwners,
  brandRepositoryMock,
  build,
} from '@stock/application/mocks/stock.mocks';

import { DismissGroupSuggestionUseCase } from './index';

const mocks = { accessibleOwners, archivedOwners, brands: brandRepositoryMock() };
let setup: DismissGroupSuggestionUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  setup = await build(DismissGroupSuggestionUseCase, [
    { provide: 'IStockBrandRepository', useValue: mocks.brands },
  ]);
});

export { mocks, setup };
