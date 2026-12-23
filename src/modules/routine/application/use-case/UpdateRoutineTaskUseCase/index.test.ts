import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];
const base = {
  accessibleOwners,
  loadMemberIds: async () => ['user-1', 'user-2'],
  taskId: 'task-1',
  userId: 'user-1',
};

function code(value: string) {
  return { response: expect.objectContaining({ code: value }) };
}

beforeEach(() => {
  spies.findTaskById.mockResolvedValue(taskFixture());
  spies.findRoutineById.mockResolvedValue(routineFixture());
  spies.updateTask.mockResolvedValue(taskFixture());
});

describe('UpdateRoutineTaskUseCase', () => {
  it('SHOULD send only the fields that came (partial update keeps the rest)', async () => {
    await setup.execute({ ...base, name: 'New name' });

    expect(spies.updateTask).toHaveBeenCalledWith('task-1', {
      assigneeIds: undefined,
      endDate: undefined,
      frequency: undefined,
      name: 'New name',
      notes: undefined,
      startDate: undefined,
      time: undefined,
    });
    expect(spies.existsTaskName).toHaveBeenCalledWith('routine-1', 'New name', 'task-1');
  });

  it('SHOULD replace frequency, time AND assignees in full', async () => {
    spies.findRoutineById.mockResolvedValue(
      routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await setup.execute({
      ...base,
      assigneeIds: ['user-2'],
      frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 },
      time: { kind: 'ANY' },
    });

    expect(spies.updateTask).toHaveBeenCalledWith(
      'task-1',
      expect.objectContaining({
        assigneeIds: ['user-2'],
        frequency: { kind: 'TIMES_PER_WEEK', timesPerWeek: 2 },
        time: { kind: 'ANY' },
      }),
    );
  });

  it('SHOULD clear the end date when the task becomes ONCE', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ endDate: '2027-01-31' }));

    await setup.execute({ ...base, frequency: { kind: 'ONCE' } });

    expect(spies.updateTask).toHaveBeenCalledWith(
      'task-1',
      expect.objectContaining({ endDate: null }),
    );
  });

  it('SHOULD check the dates against the stored ones', async () => {
    await expect(setup.execute({ ...base, endDate: '2026-12-01' })).rejects.toMatchObject(
      code('TASK_DATES_INVALID'),
    );
    await expect(setup.execute({ ...base, startDate: '2030-01-01' })).resolves.toBeDefined();
  });

  it('SHOULD answer the frequency, time, assignee AND name codes', async () => {
    await expect(
      setup.execute({ ...base, frequency: { interval: 0, kind: 'INTERVAL', unit: 'DAY' } }),
    ).rejects.toMatchObject(code('FREQUENCY_INVALID'));
    await expect(setup.execute({ ...base, time: { kind: 'X' } })).rejects.toMatchObject(
      code('TIME_INVALID'),
    );
    await expect(setup.execute({ ...base, assigneeIds: ['user-2'] })).rejects.toMatchObject(
      code('ASSIGNEE_NOT_ALLOWED'),
    );

    spies.existsTaskName.mockResolvedValue(true);
    await expect(setup.execute({ ...base, name: 'Other' })).rejects.toMatchObject(
      code('TASK_NAME_TAKEN'),
    );
  });

  it('SHOULD refuse an edit of an archived task with TASK_ARCHIVED', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ archivedAt: new Date() }));

    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject(
      code('TASK_ARCHIVED'),
    );
  });

  it('SHOULD refuse any edit when the routine is archived', async () => {
    spies.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));

    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject(
      code('ROUTINE_ARCHIVED'),
    );
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject(
      code('ROUTINE_ARCHIVED'),
    );
  });

  it('SHOULD archive a task AND be idempotent', async () => {
    await setup.execute({ ...base, archived: true });
    expect(spies.updateTask).toHaveBeenCalledWith('task-1', { archivedAt: expect.any(Date) });

    spies.updateTask.mockClear();
    spies.findTaskById.mockResolvedValue(taskFixture({ archivedAt: new Date() }));
    await setup.execute({ ...base, archived: true });
    expect(spies.updateTask).not.toHaveBeenCalled();
  });

  it('SHOULD reactivate checking the name AND the limit', async () => {
    spies.findTaskById.mockResolvedValue(taskFixture({ archivedAt: new Date() }));

    await setup.execute({ ...base, archived: false });
    expect(spies.updateTask).toHaveBeenCalledWith('task-1', { archivedAt: null });

    spies.existsTaskName.mockResolvedValueOnce(true);
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject(
      code('TASK_NAME_TAKEN'),
    );

    spies.countActiveTasks.mockResolvedValueOnce(100);
    await expect(setup.execute({ ...base, archived: false })).rejects.toMatchObject(
      code('TASK_LIMIT'),
    );
  });

  it('SHOULD answer 404 for a missing task AND 400 for an empty update', async () => {
    spies.findTaskById.mockResolvedValue(null);
    await expect(setup.execute({ ...base, name: 'x' })).rejects.toMatchObject({ status: 404 });
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 400 });
  });
});
