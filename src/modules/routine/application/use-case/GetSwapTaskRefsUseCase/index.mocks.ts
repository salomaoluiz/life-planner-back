import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { GetSwapTaskRefsUseCase } from './index';

export const { swaps } = harness;

export let setup: GetSwapTaskRefsUseCase;

beforeEach(async () => {
  setup = await compile(GetSwapTaskRefsUseCase);
});
