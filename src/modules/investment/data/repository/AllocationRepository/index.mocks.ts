import { Test } from '@nestjs/testing';

import { AllocationRepository } from './index';

const names = [
  'deleteByOwner',
  'findSettings',
  'findTargets',
  'replaceTargets',
  'upsertSettings',
] as const;

export const spies = Object.fromEntries(names.map((name) => [name, jest.fn()])) as Record<
  (typeof names)[number],
  jest.Mock
>;

export async function setup(): Promise<AllocationRepository> {
  const module = await Test.createTestingModule({
    providers: [AllocationRepository, { provide: 'IAllocationDatasource', useValue: spies }],
  }).compile();

  return module.get(AllocationRepository);
}
