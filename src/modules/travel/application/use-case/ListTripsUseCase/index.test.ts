import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ListTripsInput } from '@travel/application/dto/Trip';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripGroup } from '@travel/domain/enum';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const counts = { cancelled: 1, inProgress: 0, past: 2, upcoming: 3 };
const base: ListTripsInput = {
  accessibleOwners: owners,
  group: TripGroup.CURRENT,
  today: '2027-01-01',
};

beforeEach(() => {
  spies.list.mockResolvedValue({ hasMore: false, items: [tripFixture()] });
  spies.count.mockResolvedValue(counts);
});

describe('ListTripsUseCase', () => {
  it('SHOULD list every owner the caller reads, archived families included, with the counts', async () => {
    const result = await setup.execute(base);

    expect(spies.list).toHaveBeenCalledWith({
      cursor: undefined,
      group: 'CURRENT',
      includeCancelled: false,
      limit: 30,
      owners,
    });
    expect(spies.count).toHaveBeenCalledWith(owners);
    expect(result).toMatchObject({ counts, nextCursor: null });
    expect(result.items).toHaveLength(1);
  });

  it('SHOULD narrow to one owner AND mark the trips of an archived family read only', async () => {
    spies.list.mockResolvedValue({
      hasMore: false,
      items: [tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' })],
    });

    const result = await setup.execute({ ...base, ownerId: 'fam-old' });

    expect(spies.count).toHaveBeenCalledWith([owners[1]]);
    expect(result.items[0].readOnly).toBe(true);
  });

  it('SHOULD return the cursor of the last item when the repository has another page', async () => {
    spies.list.mockResolvedValue({ hasMore: true, items: [tripFixture({ id: 'last' })] });

    expect((await setup.execute(base)).nextCursor).toBe('1:2027-04-12|last');
    expect(
      (await setup.execute({ ...base, group: TripGroup.PAST, includeCancelled: true })).nextCursor,
    ).toBe('2027-04-12|last');
  });

  it('SHOULD answer 403 for an unreadable owner AND 400 for a malformed cursor or group', async () => {
    await expect(setup.execute({ ...base, ownerId: 'nobody' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(setup.execute({ ...base, cursor: 'nonsense' })).rejects.toMatchObject({
      status: 400,
    });
    await expect(setup.execute({ ...base, group: 'ALL' as never })).rejects.toMatchObject({
      status: 400,
    });
  });
});
