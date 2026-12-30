import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { CreateSwapRequestUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: CreateSwapRequestUseCase;

beforeEach(async () => {
  setup = await compile(CreateSwapRequestUseCase);
});
