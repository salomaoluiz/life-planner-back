import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { RefuseSwapRequestUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: RefuseSwapRequestUseCase;

beforeEach(async () => {
  setup = await compile(RefuseSwapRequestUseCase);
});
