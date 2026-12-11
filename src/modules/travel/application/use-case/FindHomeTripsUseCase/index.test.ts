import { ForbiddenException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { tripFixture } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';
import { HomeMoment, HomePlacement } from '@travel/domain/service/TripHomeMoment';

import { setup, spies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
const input = { accessibleOwners: owners, today: '2027-04-14', userId: 'user-1' };

function candidate(id: string, over: Record<string, unknown> = {}) {
  return {
    createdAt: new Date('2027-01-01T00:00:00Z'),
    dismissed: false,
    endDate: '2027-04-26',
    id,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    startDate: '2027-04-12',
    status: TripStatus.IN_PROGRESS,
    ...over,
  };
}

describe('FindHomeTripsUseCase (spec 154)', () => {
  it('SHOULD return the ranked cards, the placement and the count of the rest', async () => {
    spies.findHomeCandidates.mockResolvedValue([
      candidate('t1'),
      candidate('t2', {
        endDate: '2027-06-09',
        startDate: '2027-06-01',
        status: TripStatus.PLANNING,
      }),
      candidate('t3', {
        endDate: '2027-07-09',
        startDate: '2027-07-01',
        status: TripStatus.PLANNING,
      }),
    ]);
    spies.findByIds.mockResolvedValue([
      tripFixture({ id: 't2', status: TripStatus.PLANNING }),
      tripFixture({ id: 't1', status: TripStatus.IN_PROGRESS }),
    ]);

    const result = await setup.execute(input);

    expect(spies.findHomeCandidates).toHaveBeenCalledWith('user-1', owners, '2027-04-14');
    expect(spies.findByIds).toHaveBeenCalledWith(['t1', 't2']);
    expect(result.cards.map((card) => [card.trip.id, card.moment])).toEqual([
      ['t1', HomeMoment.DURING],
      ['t2', HomeMoment.BEFORE],
    ]);
    expect(result.moreCount).toBe(1);
    expect(result.placement).toBe(HomePlacement.TOP);
  });

  it('SHOULD answer an empty section without reading trips WHEN nothing qualifies', async () => {
    spies.findHomeCandidates.mockResolvedValue([]);

    await expect(setup.execute(input)).resolves.toEqual({
      cards: [],
      moreCount: 0,
      placement: null,
    });
    expect(spies.findByIds).not.toHaveBeenCalled();
  });

  it('SHOULD narrow the owners to the ids asked for AND refuse an id the caller cannot read', async () => {
    spies.findHomeCandidates.mockResolvedValue([]);

    await setup.execute({ ...input, ownerIds: ['fam-1'] });

    expect(spies.findHomeCandidates).toHaveBeenCalledWith('user-1', [owners[1]], '2027-04-14');
    await expect(setup.execute({ ...input, ownerIds: ['other'] })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('SHOULD skip a card whose trip vanished between the two reads', async () => {
    spies.findHomeCandidates.mockResolvedValue([candidate('t1')]);
    spies.findByIds.mockResolvedValue([]);

    await expect(setup.execute(input)).resolves.toMatchObject({ cards: [], placement: null });
  });
});
