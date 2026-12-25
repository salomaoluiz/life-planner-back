import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { roomViewFixture } from '@routine/domain/entity/mocks/routineRoom.fixture';
import { routineTemplateFixture } from '@routine/domain/entity/mocks/routineTemplate.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { roomSpies, setup, spies, templateSpies } from './index.mocks';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const base = { accessibleOwners: owners, routineId: 'routine-1', userId: 'user-1' };
function newInput(extra: Record<string, unknown> = {}) {
  return {
    mode: 'NEW' as const,
    name: ' Mel ',
    ownerId: 'user-1',
    ownerType: OwnerType.USER,
    ...extra,
  };
}

describe('SaveRoutineAsTemplateUseCase', () => {
  beforeEach(() => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ color: '#0E6B4F', description: 'About', icon: 'home' }),
    );
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({ id: 't1', name: 'b', weight: 4 }),
      taskFixture({ id: 't2', name: 'a', weight: 5 }),
      taskFixture({ archivedAt: new Date(), id: 't3', name: 'old' }),
    ]);
    templateSpies.create.mockImplementation(async (write) =>
      routineTemplateFixture({ ...write, id: 'new' }),
    );
  });

  it('SHOULD create a template with the color, icon, description and active tasks (personal: weight 2)', async () => {
    const result = await setup.execute({ ...base, input: newInput() });

    expect(result.created).toBe(true);
    expect(result.template).toMatchObject({ canWrite: true, name: 'Mel', taskCount: 2 });

    const [write, tasks, creator] = templateSpies.create.mock.calls[0];

    expect(write).toEqual({
      color: '#0E6B4F',
      description: 'About',
      icon: 'home',
      name: 'Mel',
      owner: 'USER',
      ownerId: 'user-1',
    });
    expect(tasks.map((task: { name: string; weight: number }) => [task.name, task.weight])).toEqual(
      [
        ['a', 2],
        ['b', 2],
      ],
    );
    expect(creator).toBe('user-1');
  });

  it('SHOULD keep the weights of a family routine and let the description be cleared', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await setup.execute({
      ...base,
      input: newInput({ description: null, ownerId: 'fam-1', ownerType: OwnerType.FAMILY }),
    });

    expect(templateSpies.create.mock.calls[0][0].description).toBeNull();
    expect(
      templateSpies.create.mock.calls[0][1].map((task: { weight: number }) => task.weight),
    ).toEqual([5, 4]);
  });

  it('SHOULD refuse a target owner the caller does not belong to (403) or that is archived (422)', async () => {
    await expect(
      setup.execute({ ...base, input: newInput({ ownerId: 'nope', ownerType: OwnerType.FAMILY }) }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      setup.execute({
        ...base,
        input: newInput({ ownerId: 'fam-old', ownerType: OwnerType.FAMILY }),
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(templateSpies.create).not.toHaveBeenCalled();
  });

  it('SHOULD refuse the 51st template (422), a taken name (409) and a routine with no active task', async () => {
    templateSpies.countByOwner.mockResolvedValueOnce(50);
    await expect(setup.execute({ ...base, input: newInput() })).rejects.toMatchObject({
      response: { code: 'ROUTINE_TEMPLATE_LIMIT', details: { limit: '50' } },
      status: 422,
    });

    templateSpies.existsName.mockResolvedValueOnce(true);
    await expect(setup.execute({ ...base, input: newInput() })).rejects.toMatchObject({
      response: { code: 'ROUTINE_TEMPLATE_NAME_TAKEN' },
      status: 409,
    });

    spies.findTasksByRoutine.mockResolvedValue([taskFixture({ archivedAt: new Date() })]);
    await expect(setup.execute({ ...base, input: newInput() })).rejects.toMatchObject({
      response: { code: 'ROUTINE_TEMPLATE_EMPTY' },
      status: 422,
    });
  });

  it('SHOULD refuse an archived routine but save a routine of an archived family', async () => {
    spies.findRoutineById.mockResolvedValueOnce(routineFixture({ archivedAt: new Date() }));
    await expect(setup.execute({ ...base, input: newInput() })).rejects.toMatchObject({
      response: { code: 'ROUTINE_ARCHIVED' },
    });

    spies.findRoutineById.mockResolvedValueOnce(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );
    await expect(setup.execute({ ...base, input: newInput() })).resolves.toMatchObject({
      created: true,
    });
  });

  it('SHOULD replace the tasks, color and icon only and answer created false', async () => {
    templateSpies.findById.mockResolvedValue(routineTemplateFixture({ name: 'Keep' }));
    templateSpies.replaceTasks.mockResolvedValue(routineTemplateFixture({ name: 'Keep' }));

    const result = await setup.execute({
      ...base,
      input: { mode: 'REPLACE', templateId: 'template-1' },
    });

    expect(result).toMatchObject({ created: false, template: { name: 'Keep', taskCount: 2 } });
    expect(templateSpies.replaceTasks).toHaveBeenCalledWith('template-1', {
      color: '#0E6B4F',
      icon: 'home',
      tasks: expect.any(Array),
    });
    expect(templateSpies.create).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 replacing an unreadable template and 422 for an archived family template', async () => {
    templateSpies.findById.mockResolvedValueOnce(null);
    await expect(
      setup.execute({ ...base, input: { mode: 'REPLACE', templateId: 'x' } }),
    ).rejects.toMatchObject({ status: 404 });

    templateSpies.findById.mockResolvedValueOnce(
      routineTemplateFixture({ owner: OwnerType.FAMILY, ownerId: 'other' }),
    );
    await expect(
      setup.execute({ ...base, input: { mode: 'REPLACE', templateId: 'x' } }),
    ).rejects.toMatchObject({ status: 404 });

    templateSpies.findById.mockResolvedValueOnce(
      routineTemplateFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }),
    );
    await expect(
      setup.execute({ ...base, input: { mode: 'REPLACE', templateId: 'x' } }),
    ).rejects.toMatchObject({ status: 422 });
    expect(templateSpies.replaceTasks).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for a routine of another owner', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'other' }),
    );

    await expect(setup.execute({ ...base, input: newInput() })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('SaveRoutineAsTemplateUseCase rooms (spec 185)', () => {
  it('SHOULD store the room name, mode and choice of each task', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture());
    spies.findTasksByRoutine.mockResolvedValue([
      taskFixture({ id: 't1', maintenance: true, name: 'a', roomId: 'room-1' }),
      taskFixture({ id: 't2', name: 'b' }),
    ]);
    roomSpies.list.mockResolvedValue([roomViewFixture({ id: 'room-1', name: 'Kitchen' })]);
    templateSpies.create.mockImplementation(async (write) =>
      routineTemplateFixture({ ...write, id: 'new' }),
    );

    await setup.execute({ ...base, input: newInput() });

    const tasks = templateSpies.create.mock.calls[0][1];

    expect(tasks.map((entry: { room: null | string }) => entry.room)).toEqual(['Kitchen', null]);
    expect(tasks[0]).toMatchObject({ maintenance: true, scheduleMode: 'CALENDAR' });
  });

  it('SHOULD not read the rooms when no task has one', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture());
    spies.findTasksByRoutine.mockResolvedValue([taskFixture()]);
    templateSpies.create.mockImplementation(async (write) =>
      routineTemplateFixture({ ...write, id: 'new' }),
    );

    await setup.execute({ ...base, input: newInput() });

    expect(roomSpies.list).not.toHaveBeenCalled();
  });
});
