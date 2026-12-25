import {
  accessibleOwners,
  build,
  day,
  item,
  lot,
  stockRepositoryMock,
} from '@stock/application/mocks/stock.mocks';
import StockEntity, { StockUnits } from '@stock/domain/entity/StockEntity';
import { RoutineConsumptionInput } from '@stock/domain/repository';

import { ConsumeForRoutineMarkUseCase } from './index';

const mocks = { accessibleOwners, stock: stockRepositoryMock() };
const gestureId = '9b1c0000-0000-4000-8000-000000000002';
const base = {
  accessibleOwners,
  gestureId,
  routineMarkId: 'mark',
  routineTaskId: 'task',
  today: '2026-11-10',
  userId: 'user-id',
};
const captured: {
  input?: RoutineConsumptionInput;
  operations?: ReturnType<RoutineConsumptionInput['planner']>;
} = {};
let setup: ConsumeForRoutineMarkUseCase;

// Hands the planner the locked items (the datasource would) and keeps what it answered.
function run(items: StockEntity[]) {
  mocks.stock.applyRoutineConsumption.mockImplementation(async (input: RoutineConsumptionInput) => {
    captured.input = input;
    captured.operations = input.planner(items);

    return { items };
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  captured.input = undefined;
  captured.operations = undefined;
  setup = await build(ConsumeForRoutineMarkUseCase, [
    { provide: 'IStockRepository', useValue: mocks.stock },
  ]);
});

export { base, captured, day, item, lot, mocks, run, setup, StockUnits };
