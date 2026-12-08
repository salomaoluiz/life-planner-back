import {
  accessibleOwners,
  tripInput,
  tripRepositorySpies,
  tripRow,
} from '@finance/domain/entity/mocks/TripLink.fixture';
import { TripGroupType } from '@finance/domain/entity/TripLink';

import { FindBookingLinkCandidatesUseCase } from './index';

const spies = tripRepositorySpies();
const candidates = jest.fn();
const setup = new FindBookingLinkCandidatesUseCase(
  spies as never,
  { execute: candidates } as never,
);
const params = {
  accessibleOwners,
  actorUserId: 'user-1',
  bookingId: 'book-1',
  source: 'ALL' as const,
  trip: tripInput,
};
const candidate = {
  currency: 'BRL',
  date: '2027-03-01',
  description: 'Old',
  groupId: 'c1',
  groupType: TripGroupType.SINGLE,
  owner: 'USER',
  ownerId: 'user-1',
  value: 100,
};

beforeEach(() => {
  jest.resetAllMocks();
  candidates.mockResolvedValue({
    items: [candidate, { ...candidate, groupId: 't1', groupType: TripGroupType.TRANSFER }],
    nextCursor: 'next',
  });
  spies.findRows.mockResolvedValue([
    tripRow({ accountName: 'Main', description: 'Hotel deposit', id: 'a', value: 1000 }),
    tripRow({
      description: 'Plan',
      id: 'b',
      installmentCount: 3,
      installmentPlanId: 'p1',
      value: 100,
    }),
    tripRow({
      description: 'Plan',
      id: 'c',
      installmentCount: 3,
      installmentPlanId: 'p1',
      value: 100,
    }),
    tripRow({ bookingId: 'book-9', id: 'd' }),
    tripRow({ id: 'e', transferId: 'tr1' }),
  ]);
});

describe('FindBookingLinkCandidatesUseCase', () => {
  it('SHOULD list the trip groups without booking first, grouped AND without transfers', async () => {
    const result = await setup.execute(params);

    expect(result.items.map((item) => `${item.groupId}:${item.inTrip}`)).toEqual([
      'a:true',
      'p1:true',
      'c1:false',
    ]);
    expect(result.items[1]).toMatchObject({ installmentCount: 3, value: 200 });
    expect(result.items[0]).toMatchObject({ sourceName: 'Main' });
    expect(result.nextCursor).toBe('next');
  });

  it('SHOULD filter the trip groups by the search text AND skip them after the first page', async () => {
    const searched = await setup.execute({ ...params, q: 'DEPOSIT' });

    expect(searched.items.map((item) => item.groupId)).toEqual(['a', 'c1']);

    const next = await setup.execute({ ...params, cursor: 'next' });

    expect(next.items.every((item) => !item.inTrip)).toBe(true);
    expect(spies.findRows).toHaveBeenCalledTimes(1);
  });
});
