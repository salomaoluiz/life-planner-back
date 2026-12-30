import { compile, harness } from '@routine/application/use-case/swapHarness.mocks';

import { SetOccurrenceOwnerUseCase } from './index';

export const { locks, marks, swaps, tx } = harness;

export let setup: SetOccurrenceOwnerUseCase;

beforeEach(async () => {
  setup = await compile(SetOccurrenceOwnerUseCase);
});
