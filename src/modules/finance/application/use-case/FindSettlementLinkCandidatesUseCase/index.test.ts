import { SettlementDirection } from '@finance/domain/entity/SettlementRow';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

describe('execute', () => {
  it('SHOULD look ±30 days around the date, 50 at most, skipping archived families', async () => {
    spies.findCandidates.mockResolvedValue([{ id: 'row-1' }]);

    await setup.execute({
      accessibleOwners: [
        { owner: OwnerType.USER, ownerId: 'user-1' },
        { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
      ],
      currency: 'BRL',
      date: '2027-03-24',
      direction: SettlementDirection.IN,
      tripId: 'trip-1',
    });

    expect(spies.findCandidates).toHaveBeenCalledWith({
      currency: 'BRL',
      direction: SettlementDirection.IN,
      from: '2027-02-22',
      limit: 50,
      owners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
      to: '2027-04-23',
      tripId: 'trip-1',
    });
  });
});
