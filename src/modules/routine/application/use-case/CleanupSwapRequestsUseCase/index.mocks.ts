import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { CleanupSwapRequestsUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: CleanupSwapRequestsUseCase;

beforeEach(async () => {
  setup = await compile(CleanupSwapRequestsUseCase);
});
