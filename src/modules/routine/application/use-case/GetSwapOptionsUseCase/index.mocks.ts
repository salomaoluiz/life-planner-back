import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { GetSwapOptionsUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: GetSwapOptionsUseCase;

beforeEach(async () => {
  setup = await compile(GetSwapOptionsUseCase);
});
