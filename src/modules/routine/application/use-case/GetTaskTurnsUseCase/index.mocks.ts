import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { GetTaskTurnsUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: GetTaskTurnsUseCase;

beforeEach(async () => {
  setup = await compile(GetTaskTurnsUseCase);
});
