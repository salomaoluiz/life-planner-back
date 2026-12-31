import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RoutineRepository } from './index';

const datasource = {
  countActiveRoutines: jest.fn(),
  countActiveTasks: jest.fn(),
  countByOwners: jest.fn(),
  createRoutine: jest.fn(),
  createRoutineWithTasks: jest.fn(),
  createTask: jest.fn(),
  createTasksLocked: jest.fn(),
  deleteAssigneesByMember: jest.fn(),
  deleteByOwner: jest.fn(),
  deleteRoutine: jest.fn(),
  deleteTask: jest.fn(),
  existsRoutineName: jest.fn(),
  existsTaskName: jest.fn(),
  findArchivedTasks: jest.fn(),
  findLookups: jest.fn(),
  findRoutineById: jest.fn(),
  findRoutineWithTasks: jest.fn(),
  findSummaries: jest.fn(),
  findTaskById: jest.fn(),
  findTasksByRoutine: jest.fn(),
  listPage: jest.fn(),
  moveRoutine: jest.fn(),
  reanchorRotationsOfMember: jest.fn(),
  updateRoutine: jest.fn(),
  updateTask: jest.fn(),
};
const at = new Date('2026-12-21T10:00:00.000Z');
const routineRow = {
  archived_at: null,
  color: '#4F5BD5',
  created_at: at,
  creator_id: 'u1',
  description: null,
  icon: 'clock-outline',
  id: 'r-1',
  name: 'House',
  owner: 'USER',
  owner_id: 'u1',
  updated_at: at,
};
const taskRow = {
  archived_at: null,
  assignees: [],
  assignment_mode: 'ASSIGNEES',
  created_at: at,
  creator_id: 'u1',
  day_period: null,
  end_date: null,
  frequency_interval: null,
  frequency_kind: 'ONCE',
  frequency_unit: null,
  id: 't-1',
  name: 'Trash',
  notes: null,
  rotation: null,
  routine_id: 'r-1',
  start_date: at,
  stock_items: [],
  stock_mode: 'AUTO',
  time_kind: 'ANY',
  time_of_day: null,
  times_per_week: null,
  updated_at: at,
  weekdays: null,
};

async function setup(): Promise<RoutineRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [RoutineRepository, { provide: 'IRoutineDatasource', useValue: datasource }],
  }).compile();

  return module.get(RoutineRepository);
}

describe('RoutineRepository', () => {
  it('SHOULD fold the counts into active AND archived (zero when absent)', async () => {
    const repository = await setup();

    datasource.countByOwners.mockResolvedValueOnce([
      { archived: false, count: 4 },
      { archived: true, count: 1 },
    ]);
    datasource.countByOwners.mockResolvedValueOnce([]);

    await expect(repository.countByOwners([])).resolves.toEqual({ active: 4, archived: 1 });
    await expect(repository.countByOwners([])).resolves.toEqual({ active: 0, archived: 0 });
  });

  it('SHOULD join the page with its summaries (empty summary when absent)', async () => {
    const repository = await setup();

    datasource.listPage.mockResolvedValue([
      { ...routineRow, sort_key: 'house' },
      { ...routineRow, id: 'r-2', sort_key: 'zoo' },
    ]);
    datasource.findSummaries.mockResolvedValue([
      { assignee_ids: ['u1'], routine_id: 'r-1', task_count: 2, task_preview: ['A', 'B'] },
    ]);

    const rows = await repository.listPage({
      archived: false,
      cursor: null,
      limit: 51,
      owners: [],
    });

    expect(datasource.findSummaries).toHaveBeenCalledWith(['r-1', 'r-2']);
    expect(rows[0]).toMatchObject({ assigneeIds: ['u1'], sortKey: 'house', taskCount: 2 });
    expect(rows[1]).toMatchObject({ assigneeIds: [], taskCount: 0, taskPreview: [] });
  });

  it('SHOULD answer the summary of a routine AND an empty one', async () => {
    const repository = await setup();

    datasource.findSummaries.mockResolvedValueOnce([
      { assignee_ids: [], routine_id: 'r-1', task_count: 1, task_preview: ['A'] },
    ]);
    datasource.findSummaries.mockResolvedValueOnce([]);

    await expect(repository.findSummary('r-1')).resolves.toEqual({
      assigneeIds: [],
      taskCount: 1,
      taskPreview: ['A'],
    });
    await expect(repository.findSummary('r-2')).resolves.toEqual({
      assigneeIds: [],
      taskCount: 0,
      taskPreview: [],
    });
  });

  it('SHOULD map the rows it reads AND writes', async () => {
    const repository = await setup();

    datasource.findRoutineById.mockResolvedValueOnce(routineRow).mockResolvedValueOnce(null);
    datasource.findTaskById.mockResolvedValueOnce(taskRow).mockResolvedValueOnce(null);
    datasource.createRoutine.mockResolvedValue(routineRow);
    datasource.updateRoutine.mockResolvedValue(routineRow);
    datasource.moveRoutine.mockResolvedValue(routineRow);
    datasource.createTask.mockResolvedValue(taskRow);
    datasource.updateTask.mockResolvedValue(taskRow);
    datasource.findTasksByRoutine.mockResolvedValue([taskRow]);
    datasource.findArchivedTasks.mockResolvedValue([
      {
        archived_at: at,
        day_period: null,
        end_date: null,
        frequency_interval: null,
        frequency_kind: 'ONCE',
        frequency_unit: null,
        id: 't-9',
        name: 'Old',
        schedule_changed_on: null,
        start_date: new Date('2026-12-01T00:00:00.000Z'),
        time_kind: 'ANY',
        time_of_day: null,
        times_per_week: null,
        weekdays: null,
      },
    ]);

    await expect(repository.findRoutineById('r-1')).resolves.toMatchObject({ id: 'r-1' });
    await expect(repository.findRoutineById('r-2')).resolves.toBeNull();
    await expect(repository.findTaskById('t-1')).resolves.toMatchObject({ id: 't-1' });
    await expect(repository.findTaskById('t-2')).resolves.toBeNull();
    await expect(
      repository.createRoutine(
        {
          color: '#4F5BD5',
          description: null,
          icon: 'x',
          name: 'House',
          owner: OwnerType.USER,
          ownerId: 'u1',
        },
        'u1',
      ),
    ).resolves.toMatchObject({ id: 'r-1' });
    await expect(repository.updateRoutine('r-1', {})).resolves.toMatchObject({ id: 'r-1' });
    await expect(
      repository.moveRoutine('r-1', OwnerType.FAMILY, 'fam-1', 'u1'),
    ).resolves.toMatchObject({ id: 'r-1' });
    await expect(
      repository.createTask(
        'r-1',
        {
          assigneeIds: [],
          endDate: null,
          frequency: { kind: 'ONCE' as never },
          name: 'Trash',
          notes: null,
          startDate: '2026-12-21',
          time: { kind: 'ANY' as never },
        },
        'u1',
      ),
    ).resolves.toMatchObject({ id: 't-1' });
    await expect(repository.updateTask('t-1', {})).resolves.toMatchObject({ id: 't-1' });
    await expect(repository.findTasksByRoutine('r-1', 100)).resolves.toHaveLength(1);
    await expect(repository.findArchivedTasks('r-1', 50)).resolves.toEqual([
      {
        archivedAt: at,
        endDate: null,
        frequency: { kind: 'ONCE' },
        id: 't-9',
        name: 'Old',
        scheduleChangedOn: null,
        startDate: '2026-12-01',
        time: { kind: 'ANY' },
      },
    ]);
  });

  it('SHOULD delegate counts, name checks AND deletes', async () => {
    const repository = await setup();

    datasource.countActiveRoutines.mockResolvedValue(1);
    datasource.countActiveTasks.mockResolvedValue(2);
    datasource.existsRoutineName.mockResolvedValue(true);
    datasource.existsTaskName.mockResolvedValue(false);
    datasource.deleteRoutine.mockResolvedValue(3);
    datasource.deleteByOwner.mockResolvedValue(4);
    datasource.deleteAssigneesByMember.mockResolvedValue(5);

    await expect(repository.countActiveRoutines(OwnerType.USER, 'u1')).resolves.toBe(1);
    await expect(repository.countActiveTasks('r-1')).resolves.toBe(2);
    await expect(repository.existsRoutineName(OwnerType.USER, 'u1', 'A')).resolves.toBe(true);
    await expect(repository.existsTaskName('r-1', 'A')).resolves.toBe(false);
    await expect(repository.deleteRoutine('r-1')).resolves.toBe(3);
    await expect(repository.deleteByOwner(OwnerType.USER, 'u1')).resolves.toBe(4);
    await expect(repository.deleteAssigneesByMember('fam-1', 'u2')).resolves.toBe(5);
    await repository.deleteTask('t-1');

    expect(datasource.deleteTask).toHaveBeenCalledWith('t-1');
  });

  it('SHOULD hand the entity of each locked row to the decision of a leaving member', async () => {
    const repository = await setup();
    const decide = jest.fn().mockReturnValue({ kind: 'UNCHANGED' });

    datasource.reanchorRotationsOfMember.mockImplementation(
      async (_family: string, _user: string, fn: (row: unknown) => unknown) => {
        fn(taskRow);

        return 2;
      },
    );

    await expect(repository.reanchorRotationsOfMember('fam-1', 'u2', decide)).resolves.toBe(2);
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({ id: 't-1', rotation: null }));
  });

  it('SHOULD map the routine with its tasks from the batch writes (spec 184)', async () => {
    const repository = await setup();
    const write = {
      color: '#4F5BD5',
      description: null,
      icon: 'home',
      name: 'House',
      owner: OwnerType.USER,
      ownerId: 'u1',
    };

    datasource.createRoutineWithTasks.mockResolvedValue({ routine: routineRow, tasks: [taskRow] });
    datasource.createTasksLocked.mockResolvedValue([taskRow]);

    const created = await repository.createRoutineWithTasks(write, [], 'u1');
    const decide = jest.fn();
    const locked = await repository.createTasksLocked('r-1', 'u1', decide);

    expect(created.routine).toMatchObject({ id: 'r-1', name: 'House' });
    expect(created.tasks).toHaveLength(1);
    expect(created.tasks[0]).toMatchObject({ id: 't-1', routineId: 'r-1' });
    expect(locked.map((task) => task.id)).toEqual(['t-1']);
    expect(datasource.createTasksLocked).toHaveBeenCalledWith('r-1', 'u1', decide);
  });

  it('SHOULD pass the room moves of an owner change to the datasource (spec 185)', async () => {
    const repository = await setup();
    const rooms = [{ fromRoomId: 'p1', to: { kind: 'CLEAR' as const } }];

    datasource.moveRoutine.mockResolvedValue(routineRow);
    await repository.moveRoutine('r-1', OwnerType.FAMILY, 'fam-1', 'u1', rooms);

    expect(datasource.moveRoutine).toHaveBeenCalledWith('r-1', 'FAMILY', 'fam-1', 'u1', rooms);
  });

  it('SHOULD map the routine with its tasks AND flag the archived ones (spec 187)', async () => {
    const repository = await setup();

    datasource.findRoutineWithTasks.mockResolvedValueOnce({
      ...routineRow,
      tasks: [
        { archived_at: null, id: 't-1', name: 'Vet' },
        { archived_at: at, id: 't-2', name: 'Old' },
      ],
    });
    datasource.findRoutineWithTasks.mockResolvedValueOnce(null);

    await expect(repository.findRoutineWithTasks('r-1')).resolves.toMatchObject({
      routine: { id: 'r-1' },
      tasks: [
        { archived: false, id: 't-1', name: 'Vet' },
        { archived: true, id: 't-2', name: 'Old' },
      ],
    });
    await expect(repository.findRoutineWithTasks('r-2')).resolves.toBeNull();
  });

  it('SHOULD flatten the lookups of the routines AND their tasks (spec 187)', async () => {
    const repository = await setup();

    datasource.findLookups.mockResolvedValue([
      {
        color: '#4F5BD5',
        icon: 'home',
        id: 'r-1',
        name: 'House',
        tasks: [{ id: 't-1', name: 'Vet' }],
      },
      { color: '#111111', icon: 'tools', id: 'r-2', name: 'Car', tasks: [] },
    ]);

    await expect(
      repository.findLookups({ owners: [], routineIds: ['r-1', 'r-2'], taskIds: ['t-1'] }),
    ).resolves.toEqual({
      routines: [
        { color: '#4F5BD5', icon: 'home', id: 'r-1', name: 'House' },
        { color: '#111111', icon: 'tools', id: 'r-2', name: 'Car' },
      ],
      tasks: [{ id: 't-1', name: 'Vet' }],
    });
  });
});
