import { scheduleOf } from '@finance/application/service/FinancingState';
import {
  buildFinancing,
  buildFixedFinancing,
} from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { owners, setup, spies } from './index.mocks';

function stateOf(financing: ReturnType<typeof buildFinancing>) {
  return {
    events: [],
    financing,
    item: undefined,
    payments: [],
    schedule: scheduleOf(financing, [], [], '2027-01'),
  };
}

const input = { accessibleOwners: owners, financingIds: ['financing-1'], today: '2027-01-15' };

it('SHOULD answer the month split of a SAC financing with a null amount', async () => {
  spies.load.mockResolvedValue([stateOf(buildFinancing())]);

  await expect(setup.execute(input)).resolves.toEqual([
    expect.objectContaining({
      amortization: 160000,
      id: 'financing-1',
      installmentAmount: null,
      month: '2027-01',
      termKind: 'SAC',
    }),
  ]);
});

it('SHOULD carry the kind and the fixed amount of a fixed installment financing (spec 171)', async () => {
  spies.findFinancingById.mockResolvedValue(buildFixedFinancing());
  spies.load.mockResolvedValue([stateOf(buildFixedFinancing())]);

  await expect(setup.execute(input)).resolves.toEqual([
    expect.objectContaining({
      amortization: 142130,
      fees: 8730,
      installmentAmount: 300000,
      interest: 149140,
      termKind: 'FIXED_INSTALLMENT',
    }),
  ]);
});

it('SHOULD skip financings the caller cannot read, unknown ones AND months outside the schedule', async () => {
  spies.findFinancingById.mockResolvedValueOnce(buildFinancing({ ownerId: 'other' }));
  spies.load.mockResolvedValue([]);
  await expect(setup.execute(input)).resolves.toEqual([]);

  spies.findFinancingById.mockResolvedValueOnce(undefined);
  await expect(setup.execute(input)).resolves.toEqual([]);

  spies.findFinancingById.mockResolvedValueOnce(buildFinancing());
  spies.load.mockResolvedValue([stateOf(buildFinancing())]);
  await expect(setup.execute({ ...input, today: '2025-01-15' })).resolves.toEqual([]);
});
