import {
  accessibleOwners,
  build,
  purchase,
  purchaseRepositoryMock,
  userId,
} from '@stock/application/mocks/stock.mocks';

import { ClearClosingDraftUseCase } from './index';

const now = new Date('2026-12-02T12:00:00.000Z');
const mocks = { accessibleOwners, purchases: purchaseRepositoryMock() };
const base = { accessibleOwners, id: 'purchase-id', now, userId };
let setup: ClearClosingDraftUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  mocks.purchases.findById.mockResolvedValue(purchase('purchase-id'));
  setup = await build(ClearClosingDraftUseCase, [
    { provide: 'IPurchaseRepository', useValue: mocks.purchases },
  ]);
});

export { base, mocks, now, setup };
