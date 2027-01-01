import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RecurrenceUnit, RoutineFrequencyKind, RoutineScheduleMode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, tx } from './index.mocks';

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const clock = { minutes: 600, today: '2027-03-12' };
const input = { accessibleOwners, clock, taskId: 'task-1' };
const daily = {
  interval: 1,
  kind: RoutineFrequencyKind.INTERVAL,
  unit: RecurrenceUnit.DAY,
} as const;

function found(task = taskFixture({ frequency: daily, startDate: '2027-01-01' })) {
  spies.findTaskForMark.mockResolvedValue({ routine: routineFixture(), task });
}

describe('GetTaskExpenseContextUseCase (calendar)', () => {
  it('SHOULD pick the earliest unmarked due date that is not missed yet AND read the task under its lock', async () => {
    // Every 3 days from 1 Mar: 7 Mar is missed since 10 Mar (the next due date), 10 Mar is still markable.
    found(taskFixture({ frequency: { ...daily, interval: 3 }, startDate: '2027-03-01' }));

    const result = await setup.execute(input);

    expect(spies.withTaskLock).toHaveBeenCalledWith('task-1', expect.any(Function));
    expect(result).toMatchObject({ anchorDate: '2027-03-01', mode: 'CALENDAR' });
    expect(result.openDate).toBe('2027-03-10');
  });

  it('SHOULD pick an older unmarked date WHEN the newer ones are marked', async () => {
    found(taskFixture({ frequency: { ...daily, interval: 3 }, startDate: '2027-03-01' }));
    tx.findMany.mockResolvedValue([markFixture({ dueDate: '2027-03-10' })]);

    // 7 Mar is missed, 10 Mar is marked: nothing is markable, the forecast moves to the next due date after today.
    expect((await setup.execute(input)).openDate).toBe('2027-03-13');
  });

  it('SHOULD fall to the next due date after today WHEN every due date of the window is marked', async () => {
    found();
    tx.findMany.mockImplementation(async (_taskId: string, dates: string[]) =>
      dates.map((dueDate) => markFixture({ dueDate })),
    );

    expect((await setup.execute(input)).openDate).toBe('2027-03-13');
  });

  it('SHOULD answer null WHEN the task ends today and today is marked', async () => {
    found(taskFixture({ endDate: '2027-03-12', frequency: daily, startDate: '2027-01-01' }));
    tx.findMany.mockImplementation(async (_taskId: string, dates: string[]) =>
      dates.map((dueDate) => markFixture({ dueDate })),
    );

    expect((await setup.execute(input)).openDate).toBeNull();
  });
});

describe('GetTaskExpenseContextUseCase (from last done)', () => {
  const floating = taskFixture({
    frequency: { interval: 6, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
    scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
    startDate: '2027-03-12',
  });

  it('SHOULD answer the 185 open date: the start date without a mark, the last done plus the interval with one', async () => {
    found(floating);
    tx.latest.mockResolvedValue(null);
    await expect(setup.execute(input)).resolves.toMatchObject({
      anchorDate: '2027-03-12',
      mode: 'FROM_LAST_DONE',
      openDate: '2027-03-12',
    });

    tx.latest.mockResolvedValue({
      ...markFixture({ doneOn: '2027-03-12', dueDate: '2027-03-12' }),
      closedSinceRotation: 0,
    });
    expect((await setup.execute(input)).openDate).toBe('2027-09-12');
  });
});

describe('GetTaskExpenseContextUseCase access', () => {
  it('SHOULD answer 404 for a task the caller cannot read', async () => {
    spies.findTaskForMark.mockResolvedValue(null);
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });

    spies.findTaskForMark.mockResolvedValue({
      routine: routineFixture({ ownerId: 'other' }),
      task: taskFixture(),
    });
    await expect(setup.execute(input)).rejects.toMatchObject({ status: 404 });
  });
});
