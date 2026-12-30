import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { GetSwapRequestsUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: GetSwapRequestsUseCase;

beforeEach(async () => {
  setup = await compile(GetSwapRequestsUseCase);
});
