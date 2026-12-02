import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';
import { syncRestockRows } from '@stock/data/datasource/RestockSync';

import { StockBrandRepository } from './index';

jest.mock('@stock/data/datasource/RestockSync', () => ({ syncRestockRows: jest.fn() }));

type Fn = jest.Mock;

// Every model method of the transaction client is an auto-created jest mock.
function model(): Record<string, Fn> {
  const cache: Record<string, Fn> = {};

  return new Proxy(cache, { get: (target, key: string) => (target[key] ??= jest.fn()) });
}
const models = {
  stockBrandBarcode: model(),
  stockGroupDismissal: model(),
  stockItem: model(),
  stockItemBrand: model(),
  stockLot: model(),
  stockMovement: model(),
  stockPriceHistory: model(),
  stockPurchaseRow: model(),
  stockRestockDismissal: model(),
  stockShoppingListRow: model(),
};
const raws = { $queryRaw: jest.fn() };
const client: Record<string, unknown> = { ...models, ...raws };

client.$transaction = jest.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
  callback(client),
);
let setup: StockBrandRepository;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [StockBrandRepository, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(StockBrandRepository);
});

const mocks = { models, raws, sync: jest.mocked(syncRestockRows) };

export { mocks, setup };
