import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { CancelSwapRequestUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: CancelSwapRequestUseCase;

beforeEach(async () => {
  setup = await compile(CancelSwapRequestUseCase);
});
