import { ActivityEntityType, ActivityModule } from '@activity/domain/enum';
import { Database } from '@shared/infra/db/Database';

import { ActivitySnapshotDatasource } from './index';

function reader(trip: unknown, budget: unknown = null) {
  const client = {
    family: { findUnique: jest.fn().mockResolvedValue({ name: 'Family' }) },
    trip: { findUnique: jest.fn().mockResolvedValue(trip) },
    tripBudget: { findUnique: jest.fn().mockResolvedValue(budget) },
    user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
  };

  return new ActivitySnapshotDatasource({ client } as unknown as Database);
}

describe('travel snapshots', () => {
  it('SHOULD describe a trip with its destinations AND the names of its travelers', async () => {
    const snapshot = await reader({
      currency: 'EUR',
      destinations: [{ country_code: 'PT', name: 'Lisbon' }],
      end_date: new Date('2027-04-26T00:00:00.000Z'),
      id: 't-1',
      name: 'Portugal',
      owner: 'FAMILY',
      owner_id: 'f-1',
      start_date: new Date('2027-04-12T00:00:00.000Z'),
      status: 'PLANNING',
      travelers: [
        { kind: 'MEMBER', name: null, user: { name: 'Test User' } },
        { kind: 'GUEST', name: 'Guest One', user: null },
      ],
    }).read(ActivityEntityType.TRIP, 't-1');

    expect(snapshot).toMatchObject({
      bookingDate: '2027-04-12',
      entityId: 't-1',
      fields: {
        currency: 'EUR',
        destinations: ['Lisbon (PT)'],
        status: 'PLANNING',
        travelers: ['Test User', 'Guest One'],
      },
      label: 'Portugal',
      modules: [ActivityModule.TRAVEL],
      owners: [{ ownerId: 'f-1', ownerName: 'Family', ownerType: 'FAMILY' }],
    });
  });

  it('SHOULD answer null for a missing trip', async () => {
    await expect(reader(null).read(ActivityEntityType.TRIP, 't-1')).resolves.toBeNull();
  });

  it('SHOULD describe a trip budget with its lines AND the Others amount, or answer null', async () => {
    const snapshot = await reader(null, {
      lines: [
        { amount: BigInt(800000), category: { name: 'Lodging' }, in_daily: false },
        { amount: BigInt(300000), category: { name: 'Food' }, in_daily: true },
      ],
      other_amount: BigInt(150000),
      other_in_daily: true,
      trip: {
        name: 'Portugal',
        owner: 'FAMILY',
        owner_id: 'f-1',
        start_date: new Date('2027-04-12T00:00:00.000Z'),
      },
      trip_id: 't-1',
    }).read(ActivityEntityType.TRIP_BUDGET, 't-1');

    expect(snapshot).toMatchObject({
      entityId: 't-1',
      fields: {
        lines: ['Lodging: 800000 · outside daily', 'Food: 300000'],
        otherAmount: 150000,
        otherInDaily: true,
      },
      label: 'Portugal',
      modules: [ActivityModule.TRAVEL],
    });
    await expect(reader(null).read(ActivityEntityType.TRIP_BUDGET, 't-1')).resolves.toBeNull();
  });
});
