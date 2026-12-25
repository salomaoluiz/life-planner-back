import {
  accessibleOwners,
  build,
  item,
  stockRepositoryMock,
} from '@stock/application/mocks/stock.mocks';
import { StockUnits } from '@stock/domain/entity/StockEntity';

import { RevertRoutineConsumptionUseCase } from './index';

const mocks = { accessibleOwners, stock: stockRepositoryMock() };
const gestureId = '9b1c0000-0000-4000-8000-000000000003';
let setup: RevertRoutineConsumptionUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  setup = await build(RevertRoutineConsumptionUseCase, [
    { provide: 'IStockRepository', useValue: mocks.stock },
  ]);
});

export { gestureId, item, mocks, setup, StockUnits };
