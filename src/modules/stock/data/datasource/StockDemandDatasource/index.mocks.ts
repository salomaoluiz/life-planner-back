import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { StockDemandDatasource } from './index';

export const order: string[] = [];
export const spies = { executeRaw: jest.fn(), queryRaw: jest.fn() };

const client = {
  $executeRaw: (...args: unknown[]) => {
    order.push('write');

    return spies.executeRaw(...args);
  },
  $queryRaw: (...args: unknown[]) => {
    order.push('read');

    return spies.queryRaw(...args);
  },
};

export async function setup(): Promise<StockDemandDatasource> {
  jest.resetAllMocks();
  order.length = 0;

  const module = await Test.createTestingModule({
    providers: [StockDemandDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  return module.get(StockDemandDatasource);
}
