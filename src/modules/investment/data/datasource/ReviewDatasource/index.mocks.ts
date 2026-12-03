import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { ReviewDatasource } from './index';

const spies = {
  assetFindMany: jest.fn(),
  assetUpdate: jest.fn(),
  assetUpdateMany: jest.fn(),
  queryRaw: jest.fn(),
  reviewCreate: jest.fn(),
  reviewFindFirst: jest.fn(),
  reviewFindMany: jest.fn(),
  reviewGroupBy: jest.fn(),
  settingsDeleteMany: jest.fn(),
  settingsFindMany: jest.fn(),
  settingsFindUnique: jest.fn(),
  settingsUpsert: jest.fn(),
};
const client = {
  $queryRaw: spies.queryRaw,
  $transaction: jest.fn(),
  investmentAsset: {
    findMany: spies.assetFindMany,
    update: spies.assetUpdate,
    updateMany: spies.assetUpdateMany,
  },
  investmentAssetReview: {
    create: spies.reviewCreate,
    findFirst: spies.reviewFindFirst,
    findMany: spies.reviewFindMany,
    groupBy: spies.reviewGroupBy,
  },
  investmentReviewSettings: {
    deleteMany: spies.settingsDeleteMany,
    findMany: spies.settingsFindMany,
    findUnique: spies.settingsFindUnique,
    upsert: spies.settingsUpsert,
  },
};

async function setup(): Promise<ReviewDatasource> {
  const module = await Test.createTestingModule({
    providers: [ReviewDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(ReviewDatasource);
}
function wireTransaction(): void {
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );
}

export { setup, spies, wireTransaction };
