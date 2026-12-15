import { UnprocessableEntityException } from '@nestjs/common';

import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';

import { getSplit, owners, settlementSpies, setup } from './index.mocks';

const base = {
  accessibleOwners: owners,
  blocked: [],
  group: 'TRAVELER:tr-2',
  missingRate: [],
  targets: [],
  today: '2027-04-27',
  tripId: 'trip-1',
  userId: 'user-1',
};

function withNets(household: number, guest: number) {
  getSplit.execute.mockResolvedValue({
    settlement: {
      groups: [
        { key: 'HOUSEHOLD', net: household },
        { key: 'TRAVELER:tr-2', net: guest },
      ],
    },
  });
}

describe('execute', () => {
  it('SHOULD waive the debt with a WAIVED settlement in BRL, today, without Finances', async () => {
    withNets(40, -40);

    const result = await setup.execute(base);

    expect(result).toHaveLength(1);
    expect(settlementSpies.create).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({
        amount: 40,
        amountBrl: 40,
        currency: 'BRL',
        date: '2027-04-27',
        financeMode: TripSettlementFinanceMode.NONE,
        from: { household: false, travelerIds: ['tr-2'] },
        kind: TripSettlementKind.WAIVED,
        to: { household: true, travelerIds: ['tr-1'] },
      }),
      'user-1',
    );
  });

  it('SHOULD refuse when the group does not owe', async () => {
    withNets(-40, 40);

    await expect(setup.execute(base)).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(settlementSpies.create).not.toHaveBeenCalled();
  });
});
