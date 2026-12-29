import { Test } from '@nestjs/testing';

import { RoutineService } from '@api/routine/v1/routine.service';
import { GetFamilyMembersUseCase } from '@family/application/use-case/GetFamilyMembersUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { CreateRoutineTaskUseCase } from '@routine/application/use-case/CreateRoutineTaskUseCase';
import { CreateRoutineUseCase } from '@routine/application/use-case/CreateRoutineUseCase';
import { DeleteRoutineTaskUseCase } from '@routine/application/use-case/DeleteRoutineTaskUseCase';
import { DeleteRoutineUseCase } from '@routine/application/use-case/DeleteRoutineUseCase';
import { GetRoutineByIdUseCase } from '@routine/application/use-case/GetRoutineByIdUseCase';
import { ListRoutinesUseCase } from '@routine/application/use-case/ListRoutinesUseCase';
import { UpdateRoutineTaskUseCase } from '@routine/application/use-case/UpdateRoutineTaskUseCase';
import { UpdateRoutineUseCase } from '@routine/application/use-case/UpdateRoutineUseCase';
import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';

const spies = {
  createRoutine: jest.fn(),
  createTask: jest.fn(),
  deleteRoutine: jest.fn(),
  deleteTask: jest.fn(),
  families: jest.fn(),
  getRoutine: jest.fn(),
  icons: jest.fn(),
  list: jest.fn(),
  members: jest.fn(),
  updateRoutine: jest.fn(),
  updateTask: jest.fn(),
};
const owners = [
  { archived: undefined, owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
];
async function setup(): Promise<RoutineService> {
  jest.resetAllMocks();
  spies.families.mockResolvedValue([{ archived: true, familyId: 'fam-1', name: 'Family One' }]);

  const module = await Test.createTestingModule({
    providers: [
      RoutineService,
      { provide: ListRoutinesUseCase, useValue: { execute: spies.list } },
      { provide: GetRoutineByIdUseCase, useValue: { execute: spies.getRoutine } },
      { provide: CreateRoutineUseCase, useValue: { execute: spies.createRoutine } },
      { provide: UpdateRoutineUseCase, useValue: { execute: spies.updateRoutine } },
      { provide: DeleteRoutineUseCase, useValue: { execute: spies.deleteRoutine } },
      { provide: CreateRoutineTaskUseCase, useValue: { execute: spies.createTask } },
      { provide: UpdateRoutineTaskUseCase, useValue: { execute: spies.updateTask } },
      { provide: DeleteRoutineTaskUseCase, useValue: { execute: spies.deleteTask } },
      { provide: GetUserFamilyAccessUseCase, useValue: { execute: spies.families } },
      { provide: GetFamilyMembersUseCase, useValue: { execute: spies.members } },
      { provide: GetCategoryIconsUseCase, useValue: { execute: spies.icons } },
    ],
  }).compile();

  return module.get(RoutineService);
}
function summary(overrides = {}) {
  return {
    ...routineFixture(overrides),
    assigneeIds: [],
    readOnly: false,
    taskCount: 2,
    taskPreview: ['A', 'B'],
  };
}

describe('RoutineService', () => {
  it('SHOULD list with the readable owners AND map the owner name (family name, "" for personal)', async () => {
    const service = await setup();

    spies.list.mockResolvedValue({
      counts: { active: 2, archived: 0 },
      items: [
        summary(),
        { ...summary({ id: 'r-2', owner: 'FAMILY', ownerId: 'fam-1' }), readOnly: true },
      ],
      nextCursor: 'next',
    });

    const page = await service.list('user-1', { archived: false });

    expect(spies.list).toHaveBeenCalledWith({ accessibleOwners: owners, archived: false });
    expect(page.items[0].owner).toEqual({ id: 'user-1', name: '', type: 'USER' });
    expect(page.items[1]).toMatchObject({
      owner: { id: 'fam-1', name: 'Family One', type: 'FAMILY' },
      readOnly: true,
    });
    expect(page).toMatchObject({ counts: { active: 2, archived: 0 }, nextCursor: 'next' });
  });

  it('SHOULD map the detail (dates as ISO strings)', async () => {
    const service = await setup();
    const archivedAt = new Date('2026-12-01T00:00:00.000Z');

    spies.getRoutine.mockResolvedValue({
      archivedTasks: [{ archivedAt, id: 't-9', name: 'Old' }],
      item: summary(),
      tasks: [taskFixture({ archivedAt })],
    });

    const detail = await service.get('user-1', 'routine-1');

    expect(detail.archivedTasks).toEqual([
      { archivedAt: '2026-12-01T00:00:00.000Z', id: 't-9', name: 'Old' },
    ]);
    expect(detail.tasks[0]).toMatchObject({
      archivedAt: '2026-12-01T00:00:00.000Z',
      frequency: { kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3, 5] },
      time: { kind: 'EXACT', time: '20:00' },
    });
    expect(detail.item.archivedAt).toBeNull();
  });

  it('SHOULD read the icon catalog only when an icon is sent', async () => {
    const service = await setup();

    spies.createRoutine.mockResolvedValue(summary());
    spies.updateRoutine.mockResolvedValue(summary());
    spies.icons.mockResolvedValue([{ name: 'home' }, { name: 'dog' }]);

    await service.create('user-1', { name: 'House' });
    expect(spies.icons).not.toHaveBeenCalled();

    await service.create('user-1', { icon: 'home', name: 'House' });
    expect(spies.createRoutine).toHaveBeenLastCalledWith(
      expect.objectContaining({ iconCatalog: ['home', 'dog'], userId: 'user-1' }),
    );

    await service.update('user-1', 'r-1', { icon: 'dog' });
    expect(spies.updateRoutine).toHaveBeenCalledWith(
      expect.objectContaining({ iconCatalog: ['home', 'dog'], id: 'r-1' }),
    );
  });

  it('SHOULD resolve the joined members of a family for a task write', async () => {
    const service = await setup();

    spies.createTask.mockResolvedValue(taskFixture());
    spies.updateTask.mockResolvedValue(taskFixture());
    spies.members.mockResolvedValue([
      { status: 'JOINED', userId: 'user-1' },
      { status: 'PENDING', userId: 'user-2' },
      { status: 'JOINED', userId: null },
      { status: 'JOINED', userId: 'user-3' },
    ]);

    await service.createTask('user-1', 'routine-1', { name: 'Trash' });
    await service.updateTask('user-1', 'task-1', { name: 'Trash' });

    const create = spies.createTask.mock.calls[0][0];
    const update = spies.updateTask.mock.calls[0][0];

    expect(create).toMatchObject({ routineId: 'routine-1', userId: 'user-1' });
    await expect(create.loadMemberIds('fam-1')).resolves.toEqual(['user-1', 'user-3']);
    expect(update).toMatchObject({ taskId: 'task-1' });
    expect(spies.members).toHaveBeenCalledWith({ familyId: 'fam-1', userId: 'user-1' });
    await expect(update.loadMemberIds('fam-1')).resolves.toEqual(['user-1', 'user-3']);
  });

  it('SHOULD map archivedAt of routine and task to ISO strings when archived', async () => {
    const service = await setup();
    const archivedAt = new Date('2026-01-02T03:04:05.000Z');

    spies.createRoutine.mockResolvedValue(routineFixture({ archivedAt }));
    spies.createTask.mockResolvedValue(taskFixture({ archivedAt }));

    const routine = await service.create('user-1', { name: 'House' });
    const task = await service.createTask('user-1', 'routine-1', { name: 'Trash' });

    expect(routine.item.archivedAt).toBe('2026-01-02T03:04:05.000Z');
    expect(task.item.archivedAt).toBe('2026-01-02T03:04:05.000Z');
  });

  it('SHOULD answer no members when the family is unreadable', async () => {
    const service = await setup();

    spies.createTask.mockResolvedValue(taskFixture());
    spies.members.mockRejectedValue(new Error('404'));

    await service.createTask('user-1', 'routine-1', {});

    await expect(spies.createTask.mock.calls[0][0].loadMemberIds('fam-9')).resolves.toEqual([]);
  });

  it('SHOULD pass the deletes with the readable owners', async () => {
    const service = await setup();

    await service.delete('user-1', 'r-1');
    await service.deleteTask('user-1', 't-1');

    expect(spies.deleteRoutine).toHaveBeenCalledWith({ accessibleOwners: owners, id: 'r-1' });
    expect(spies.deleteTask).toHaveBeenCalledWith({ accessibleOwners: owners, taskId: 't-1' });
  });
});
