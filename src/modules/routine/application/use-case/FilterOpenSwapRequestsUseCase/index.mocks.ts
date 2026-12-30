import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { FilterOpenSwapRequestsUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: FilterOpenSwapRequestsUseCase;

beforeEach(async () => {
  setup = await compile(FilterOpenSwapRequestsUseCase);
});
