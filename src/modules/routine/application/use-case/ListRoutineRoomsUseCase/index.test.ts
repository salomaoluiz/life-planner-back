import { roomViewFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];

describe('ListRoutineRoomsUseCase', () => {
  it('SHOULD seed the 7 rooms on the first read AND not seed on the second', async () => {
    const seeded = Array.from({ length: 7 }, (_, index) =>
      roomViewFixture({ id: `room-${index}`, position: index }),
    );

    spies.findSeed.mockResolvedValueOnce(null);
    spies.seed.mockResolvedValue(seeded);
    spies.list.mockResolvedValue(seeded);

    const first = await setup.execute({ accessibleOwners, locale: 'pt-BR', ownerId: 'user-1' });

    expect(first.items).toHaveLength(7);
    expect(first.readOnly).toBe(false);
    expect(spies.seed).toHaveBeenCalledTimes(1);

    const second = await setup.execute({ accessibleOwners, ownerId: 'user-1' });

    expect(second.items).toHaveLength(7);
    expect(spies.seed).toHaveBeenCalledTimes(1);
  });

  it('SHOULD list an empty owner without reseeding once every room was deleted (AC 195)', async () => {
    spies.list.mockResolvedValue([]);

    await expect(setup.execute({ accessibleOwners, ownerId: 'user-1' })).resolves.toEqual({
      items: [],
      readOnly: false,
    });
    expect(spies.seed).not.toHaveBeenCalled();
  });

  it('SHOULD return the same 7 rooms to two simultaneous first reads', async () => {
    const seeded = Array.from({ length: 7 }, (_, index) =>
      roomViewFixture({ id: `room-${index}`, position: index }),
    );

    spies.findSeed.mockResolvedValue(null);
    // The repository answers the rooms of the winner to the loser too.
    spies.seed.mockResolvedValue(seeded);

    const [a, b] = await Promise.all([
      setup.execute({ accessibleOwners, ownerId: 'user-1' }),
      setup.execute({ accessibleOwners, ownerId: 'user-1' }),
    ]);

    expect(a.items).toEqual(seeded);
    expect(b.items).toEqual(seeded);
  });

  it('SHOULD read an archived family as read only AND never seed it', async () => {
    spies.findSeed.mockResolvedValue(null);
    spies.list.mockResolvedValue([roomViewFixture()]);

    const result = await setup.execute({ accessibleOwners, ownerId: 'fam-old' });

    expect(result.readOnly).toBe(true);
    expect(result.items).toHaveLength(1);
    expect(spies.seed).not.toHaveBeenCalled();
  });

  it('SHOULD answer 403 for an owner the caller cannot read', async () => {
    await expect(setup.execute({ accessibleOwners, ownerId: 'other' })).rejects.toMatchObject({
      status: 403,
    });
  });
});
