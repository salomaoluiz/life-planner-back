import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { AcceptSwapRequestUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: AcceptSwapRequestUseCase;

beforeEach(async () => {
  setup = await compile(AcceptSwapRequestUseCase);
});
