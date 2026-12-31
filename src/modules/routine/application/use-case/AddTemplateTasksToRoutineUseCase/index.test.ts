import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { roomViewFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { RoutineTaskWrite } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { roomSpies, setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const clock = { minutes: 600, today: '2026-12-24' };
const day = { interval: 1, kind: 'INTERVAL', unit: 'DAY' };
function task(name: string, extra: Record<string, unknown> = {}) {
  return {
    frequency: day,
    name,
    time: { kind: 'ANY' },
    ...extra,
  };
}
const base = {
  accessibleOwners,
  clock,
  routineId: 'routine-1',
  tasks: [task('Vacuum'), task('Clean the bathrooms'), task('Dust the furniture'), task('Mop')],
  userId: 'user-1',
};

// Runs `decide` like the datasource does, with the state read under the lock.
function lock(current: { count: number; names: string[] }): void {
  spies.createTasksLocked.mockImplementation(
    async (
      _id: string,
      _creator: string,
      decide: (state: { count: number; names: string[] }) => RoutineTaskWrite[],
    ) => decide(current).map((write, index) => taskFixture({ id: `t${index}`, name: write.name })),
  );
}

describe('AddTemplateTasksToRoutineUseCase', () => {
  beforeEach(() => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
  });

  it('SHOULD add the new tasks and list the skipped names (accent and case insensitive)', async () => {
    lock({ count: 2, names: ['clean the bathrooms', 'DÚST the furniture'] });

    const result = await setup.execute(base);

    expect(result.created.map((entry) => entry.name)).toEqual(['Vacuum', 'Mop']);
    expect(result.skipped).toEqual(['Clean the bathrooms', 'Dust the furniture']);
    expect(spies.createTasksLocked).toHaveBeenCalledWith(
      'routine-1',
      'user-1',
      expect.any(Function),
    );
  });

  it('SHOULD answer nothing to add when every name exists', async () => {
    lock({ count: 4, names: ['Vacuum', 'Clean the bathrooms', 'Dust the furniture', 'Mop'] });

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'ROUTINE_TEMPLATE_NOTHING_TO_ADD' },
      status: 422,
    });
  });

  it('SHOULD refuse 98 + 4 with the limit details and accept 98 + 2', async () => {
    lock({ count: 98, names: [] });
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TASK_LIMIT', details: { adding: '4', count: '98', limit: '100' } },
    });

    lock({ count: 98, names: [] });
    await expect(setup.execute({ ...base, tasks: base.tasks.slice(0, 2) })).resolves.toMatchObject({
      skipped: [],
    });
  });

  it('SHOULD refuse an archived routine, an archived family and a routine of another owner', async () => {
    spies.findRoutineById.mockResolvedValueOnce(
      routineFixture({ archivedAt: new Date(), owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'ROUTINE_ARCHIVED' },
    });

    spies.findRoutineById.mockResolvedValueOnce(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 422 });

    spies.findRoutineById.mockResolvedValueOnce(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'other' }),
    );
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });
    expect(spies.createTasksLocked).not.toHaveBeenCalled();
  });

  it('SHOULD ignore the weights on a personal routine and keep them on a family one, starting today', async () => {
    const writes: RoutineTaskWrite[][] = [];

    spies.createTasksLocked.mockImplementation(
      async (
        _id: string,
        _creator: string,
        decide: (state: { count: number; names: string[] }) => RoutineTaskWrite[],
      ) => {
        writes.push(decide({ count: 0, names: [] }));

        return [];
      },
    );

    await setup.execute({ ...base, tasks: [task('A', { weight: 4 })] });

    spies.findRoutineById.mockResolvedValue(routineFixture());
    await setup.execute({ ...base, tasks: [task('A', { weight: 4 })] });

    expect(writes[0][0]).toMatchObject({ assigneeIds: [], startDate: '2026-12-24', weight: 4 });
    expect(writes[1][0]).not.toHaveProperty('weight');
  });

  it('SHOULD skip a name repeated inside the request once', async () => {
    lock({ count: 0, names: [] });

    const result = await setup.execute({ ...base, tasks: [task('Mop'), task('mop')] });

    expect(result.created).toHaveLength(1);
    expect(result.skipped).toEqual(['mop']);
  });
});

describe('AddTemplateTasksToRoutineUseCase rooms (spec 185)', () => {
  it('SHOULD create the missing rooms in the same lock call AND list their names', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );
    roomSpies.list.mockResolvedValue([roomViewFixture({ id: 'room-k', name: 'Kitchen' })]);

    let written: RoutineTaskWrite[] = [];

    spies.createTasksLocked.mockImplementation(
      async (
        _id: string,
        _creator: string,
        decide: (state: { count: number; names: string[] }) => RoutineTaskWrite[],
      ) => {
        written = decide({ count: 0, names: ['Skipped'] });

        return written.map((write, index) => taskFixture({ id: `t${index}`, name: write.name }));
      },
    );

    const result = await setup.execute({
      ...base,
      tasks: [
        task('Skipped', { room: 'Yard' }),
        task('Filter', { room: 'kitchen' }),
        task('Gutters', { room: 'Balcony/Yard' }),
      ],
    });

    expect(roomSpies.findSeed).toHaveBeenCalledTimes(1);
    expect(result.roomsCreated).toEqual(['Balcony/Yard']);
    expect(result.skipped).toEqual(['Skipped']);
    expect(written[0]).toMatchObject({ roomId: 'room-k' });
    expect(written[1].newRoom).toMatchObject({ icon: 'flower', name: 'Balcony/Yard' });
  });
});
