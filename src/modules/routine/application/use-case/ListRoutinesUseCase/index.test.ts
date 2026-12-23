import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { decodeRoutineCursor, encodeRoutineCursor } from '@routine/domain/service/RoutineCursor';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

function rows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    assigneeIds: [],
    routine: routineFixture({ id: `r-${index}`, name: `Routine ${index}` }),
    sortKey: `routine ${index}`,
    taskCount: 1,
    taskPreview: ['A'],
  }));
}

beforeEach(() => {
  spies.countByOwners.mockResolvedValue({ active: 3, archived: 1 });
});

describe('ListRoutinesUseCase', () => {
  it('SHOULD list with a page size of 50 (reads 51) AND the counts', async () => {
    spies.listPage.mockResolvedValue(rows(2));

    const page = await setup.execute({ accessibleOwners });

    expect(spies.listPage).toHaveBeenCalledWith({
      archived: false,
      cursor: null,
      limit: 51,
      owners: accessibleOwners,
    });
    expect(page).toMatchObject({ counts: { active: 3, archived: 1 }, nextCursor: null });
    expect(page.items).toHaveLength(2);
  });

  it('SHOULD have no next page for exactly 50 rows', async () => {
    spies.listPage.mockResolvedValue(rows(50));

    const page = await setup.execute({ accessibleOwners });

    expect(page.items).toHaveLength(50);
    expect(page.nextCursor).toBeNull();
  });

  it('SHOULD return a cursor of the 50th row for 51 rows', async () => {
    spies.listPage.mockResolvedValue(rows(51));

    const page = await setup.execute({ accessibleOwners });

    expect(page.items).toHaveLength(50);
    expect(decodeRoutineCursor(page.nextCursor as string)).toEqual({
      id: 'r-49',
      key: 'routine 49',
    });
  });

  it('SHOULD pass the decoded cursor AND the archived flag', async () => {
    spies.listPage.mockResolvedValue([]);

    await setup.execute({
      accessibleOwners,
      archived: true,
      cursor: encodeRoutineCursor({ id: 'r-1', key: 'a' }),
    });

    expect(spies.listPage).toHaveBeenCalledWith(
      expect.objectContaining({ archived: true, cursor: { id: 'r-1', key: 'a' } }),
    );
  });

  it('SHOULD filter by owner AND count with the same filter', async () => {
    spies.listPage.mockResolvedValue([]);

    await setup.execute({ accessibleOwners, ownerId: 'user-1' });

    const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

    expect(spies.listPage).toHaveBeenCalledWith(expect.objectContaining({ owners }));
    expect(spies.countByOwners).toHaveBeenCalledWith(owners);
  });

  it('SHOULD answer 403 for an owner the caller cannot read', async () => {
    await expect(setup.execute({ accessibleOwners, ownerId: 'fam-9' })).rejects.toMatchObject({
      status: 403,
    });
  });

  it('SHOULD flag the routines of an archived family as read only', async () => {
    spies.listPage.mockResolvedValue([
      {
        ...rows(1)[0],
        routine: routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
      },
    ]);

    const page = await setup.execute({ accessibleOwners });

    expect(page.items[0].readOnly).toBe(true);
  });

  it('SHOULD answer 400 for a bad cursor', async () => {
    await expect(setup.execute({ accessibleOwners, cursor: 'zzz' })).rejects.toMatchObject({
      status: 400,
    });
  });
});
