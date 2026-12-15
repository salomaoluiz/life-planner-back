import { settlementAccountFixture } from '@finance/domain/entity/mocks/settlementRow.fixture';

import { owners, setup, spies } from './index.mocks';

describe('execute', () => {
  it('SHOULD move the row to the (possibly new) account with the new value and date', async () => {
    spies.findAccount.mockResolvedValue(
      settlementAccountFixture({ id: 'account-2', name: 'Savings' }),
    );

    await expect(
      setup.execute({
        accessibleOwners: owners,
        accountId: 'account-2',
        currency: 'BRL',
        date: '2027-03-23',
        notes: 'pix',
        transactionId: 'row-1',
        value: 60000,
      }),
    ).resolves.toBe('Savings');
    expect(spies.updateRow).toHaveBeenCalledWith('row-1', {
      accountId: 'account-2',
      date: '2027-03-23',
      notes: 'pix',
      value: 60000,
    });
  });
});
