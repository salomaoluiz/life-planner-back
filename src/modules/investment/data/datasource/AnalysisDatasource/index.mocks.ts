import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { AnalysisDatasource } from './index';

const spies = {
  answerFindMany: jest.fn(),
  assetFindMany: jest.fn(),
  assetLinkCreateMany: jest.fn(),
  assetLinkDeleteMany: jest.fn(),
  classCreateMany: jest.fn(),
  classDeleteMany: jest.fn(),
  groupAggregate: jest.fn(),
  groupCreate: jest.fn(),
  groupDeleteMany: jest.fn(),
  groupFindMany: jest.fn(),
  groupFindUnique: jest.fn(),
  groupFindUniqueOrThrow: jest.fn(),
  groupUpdate: jest.fn(),
  groupUpdateMany: jest.fn(),
  queryRaw: jest.fn(),
  questionCreate: jest.fn(),
  questionFindMany: jest.fn(),
  questionUpdate: jest.fn(),
  questionUpdateMany: jest.fn(),
  reviewCount: jest.fn(),
  reviewFindMany: jest.fn(),
};
const client = {
  $queryRaw: spies.queryRaw,
  $transaction: jest.fn(),
  investmentAnalysisGroup: {
    aggregate: spies.groupAggregate,
    create: spies.groupCreate,
    deleteMany: spies.groupDeleteMany,
    findMany: spies.groupFindMany,
    findUnique: spies.groupFindUnique,
    findUniqueOrThrow: spies.groupFindUniqueOrThrow,
    update: spies.groupUpdate,
    updateMany: spies.groupUpdateMany,
  },
  investmentAnalysisGroupClass: {
    createMany: spies.classCreateMany,
    deleteMany: spies.classDeleteMany,
  },
  investmentAnalysisQuestion: {
    create: spies.questionCreate,
    findMany: spies.questionFindMany,
    update: spies.questionUpdate,
    updateMany: spies.questionUpdateMany,
  },
  investmentAsset: { findMany: spies.assetFindMany },
  investmentAssetAnalysisGroup: {
    createMany: spies.assetLinkCreateMany,
    deleteMany: spies.assetLinkDeleteMany,
  },
  investmentAssetReview: { count: spies.reviewCount, findMany: spies.reviewFindMany },
  investmentReviewAnswer: { findMany: spies.answerFindMany },
};

async function setup(): Promise<AnalysisDatasource> {
  const module = await Test.createTestingModule({
    providers: [AnalysisDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(AnalysisDatasource);
}
function wireTransaction(): void {
  client.$transaction.mockImplementation(async (work: (tx: unknown) => Promise<unknown>) =>
    work(client),
  );
}

export { setup, spies, wireTransaction };
