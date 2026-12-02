import {
  accessibleOwners,
  build,
  purchase,
  purchaseRepositoryMock,
  userId,
} from '@stock/application/mocks/stock.mocks';

import { SaveClosingDraftUseCase } from './index';

const now = new Date('2026-12-02T12:00:00.000Z');
const mocks = { accessibleOwners, purchases: purchaseRepositoryMock() };
const draft = { step: 'PRICES' as const, version: 1 as const };
const base = { accessibleOwners, draft, id: 'purchase-id', now, userId };
function locked() {
  return purchase('purchase-id', {
    closingAt: new Date(now.getTime() - 60_000),
    closingBy: userId,
  });
}
let setup: SaveClosingDraftUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  mocks.purchases.findById.mockResolvedValue(locked());
  mocks.purchases.saveDraft.mockImplementation(
    async (_id: string, _by: string, _draft: unknown, at: Date) => at,
  );
  setup = await build(SaveClosingDraftUseCase, [
    { provide: 'IPurchaseRepository', useValue: mocks.purchases },
  ]);
});

export { base, locked, mocks, now, setup };
