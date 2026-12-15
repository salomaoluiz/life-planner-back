import { TransactionType } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

function row(overrides: Record<string, unknown> = {}) {
  return {
    amountEstimated: false,
    categoryId: 'cat',
    currency: 'BRL',
    date: '2027-04-12',
    description: 'Dinner',
    id: 'row-1',
    installmentPlanId: null,
    local: null,
    owner: OwnerType.USER,
    ownerId: 'user-id',
    projected: false,
    recurrenceId: null,
    splitDescription: null,
    splitId: null,
    systemKey: null,
    transferId: null,
    type: TransactionType.EXPENSE,
    value: 1000,
    ...overrides,
  };
}

describe('execute', () => {
  it('SHOULD read the rows once AND not read rates when every row is BRL', async () => {
    const resolveRates = jest.fn();

    mocks.tripRepository.findRows.mockResolvedValue([row()]);

    const result = await setup.execute({ resolveRates, tripId: 't1' });

    expect(result.targets).toHaveLength(1);
    expect(mocks.tripRepository.findRows).toHaveBeenCalledWith('t1');
    expect(resolveRates).not.toHaveBeenCalled();
  });

  it('SHOULD convert a foreign row with ONE batched rate read', async () => {
    const resolveRates = jest
      .fn()
      .mockResolvedValue([{ currency: 'USD', date: '2027-04-12', rate: '5.00' }]);

    mocks.tripRepository.findRows.mockResolvedValue([row({ currency: 'USD' })]);

    const result = await setup.execute({ resolveRates, tripId: 't1' });

    expect(resolveRates).toHaveBeenCalledTimes(1);
    expect(result.targets[0].amountBrl).toBe(5000);
  });
});
