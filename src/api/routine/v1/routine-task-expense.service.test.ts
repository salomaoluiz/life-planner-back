import { Test } from '@nestjs/testing';

import {
  RoutineTaskExpenseService,
  toPlanOutput,
} from '@api/routine/v1/routine-task-expense.service';
import { ConfirmManagedOccurrenceUseCase } from '@finance/application/use-case/ConfirmManagedOccurrenceUseCase';
import { DeleteManagedOccurrenceRowUseCase } from '@finance/application/use-case/DeleteManagedOccurrenceRowUseCase';
import { EndManagedRecurrencesUseCase } from '@finance/application/use-case/EndManagedRecurrencesUseCase';
import { FindManagedRecurrencesByTasksUseCase } from '@finance/application/use-case/FindManagedRecurrencesByTasksUseCase';
import { SaveManagedRecurrenceUseCase } from '@finance/application/use-case/SaveManagedRecurrenceUseCase';
import { SyncManagedRecurrenceUseCase } from '@finance/application/use-case/SyncManagedRecurrenceUseCase';
import RecurrenceEntityFixture from '@finance/domain/entity/mocks/RecurrenceEntity.fixture';
import { GetTaskExpenseContextUseCase } from '@routine/application/use-case/GetTaskExpenseContextUseCase';
import { SetTaskMarkExpenseRowUseCase } from '@routine/application/use-case/SetTaskMarkExpenseRowUseCase';
import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RecurrenceUnit, RoutineFrequencyKind, RoutineMarkStatus } from '@routine/domain/enum';

const spies = {
  confirm: jest.fn(),
  context: jest.fn(),
  deleteRow: jest.fn(),
  end: jest.fn(),
  find: jest.fn(),
  save: jest.fn(),
  setRow: jest.fn(),
  sync: jest.fn(),
};
const owners = [{ owner: 'USER', ownerId: 'user-1' }] as never;
const clock = { minutes: 600, today: '2027-03-12' };
const monthly = {
  interval: 6,
  kind: RoutineFrequencyKind.INTERVAL,
  unit: RecurrenceUnit.MONTH,
} as const;
const active = new RecurrenceEntityFixture()
  .withFields({ id: 'series-1', routineTaskId: 'task-1' })
  .build();

function context(overrides: Record<string, unknown> = {}) {
  return {
    anchorDate: '2027-03-12',
    mode: 'FROM_LAST_DONE',
    openDate: '2027-03-12',
    routine: routineFixture({ id: 'routine-1' }),
    task: taskFixture({ frequency: monthly, id: 'task-1', name: 'Pest control' }),
    ...overrides,
  };
}
async function setup(): Promise<RoutineTaskExpenseService> {
  jest.resetAllMocks();
  spies.context.mockResolvedValue(context());
  spies.find.mockResolvedValue(new Map([['task-1', active]]));
  spies.confirm.mockResolvedValue({
    currency: 'BRL',
    date: '2027-03-12',
    reused: false,
    rowId: 'row-1',
    value: 35_000,
  });

  const module = await Test.createTestingModule({
    providers: [
      RoutineTaskExpenseService,
      { provide: ConfirmManagedOccurrenceUseCase, useValue: { execute: spies.confirm } },
      { provide: DeleteManagedOccurrenceRowUseCase, useValue: { execute: spies.deleteRow } },
      { provide: EndManagedRecurrencesUseCase, useValue: { execute: spies.end } },
      { provide: FindManagedRecurrencesByTasksUseCase, useValue: { execute: spies.find } },
      { provide: GetTaskExpenseContextUseCase, useValue: { execute: spies.context } },
      { provide: SaveManagedRecurrenceUseCase, useValue: { execute: spies.save } },
      { provide: SetTaskMarkExpenseRowUseCase, useValue: { execute: spies.setRow } },
      { provide: SyncManagedRecurrenceUseCase, useValue: { execute: spies.sync } },
    ],
  }).compile();

  return module.get(RoutineTaskExpenseService);
}

const plan = { accountId: 'account-1', categoryId: 'category-1', value: 35_000 };

describe('RoutineTaskExpenseService.applyPlan', () => {
  it('SHOULD save the series with the rule of the task, its schedule AND the name as the default description', async () => {
    const service = await setup();

    await service.applyPlan({ accessibleOwners: owners, clock, plan, taskId: 'task-1' });

    expect(spies.save).toHaveBeenCalledWith({
      accessibleOwners: owners,
      owner: 'USER',
      ownerId: 'user-1',
      routineId: 'routine-1',
      rule: { interval: 6, unit: 'MONTH' },
      schedule: {
        mode: 'FROM_LAST_DONE',
        openDate: '2027-03-12',
        taskEndDate: null,
        taskStartDate: '2027-03-12',
      },
      taskId: 'task-1',
      template: expect.objectContaining({
        description: 'Pest control',
        notes: null,
        value: 35_000,
      }),
    });
  });

  it('SHOULD refuse ONCE and TIMES_PER_WEEK (FREQUENCY) AND two weekdays (WEEKDAYS)', async () => {
    const service = await setup();
    async function refuse(frequency: unknown) {
      spies.context.mockResolvedValue(
        context({ task: taskFixture({ frequency: frequency as never }) }),
      );

      return service.applyPlan({ accessibleOwners: owners, clock, plan, taskId: 'task-1' });
    }

    await expect(refuse({ kind: RoutineFrequencyKind.ONCE })).rejects.toMatchObject({
      response: { code: 'EXPENSE_PLAN_NOT_ALLOWED', reason: 'FREQUENCY' },
    });
    await expect(
      refuse({ kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 }),
    ).rejects.toMatchObject({ response: { reason: 'FREQUENCY' } });
    await expect(
      refuse({ interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: 'WEEK', weekdays: [1, 3] }),
    ).rejects.toMatchObject({ response: { reason: 'WEEKDAYS' } });
    expect(spies.save).not.toHaveBeenCalled();
  });

  it('SHOULD accept a WEEK task with a single weekday', async () => {
    const service = await setup();

    spies.context.mockResolvedValue(
      context({
        task: taskFixture({
          frequency: {
            interval: 1,
            kind: RoutineFrequencyKind.INTERVAL,
            unit: RecurrenceUnit.WEEK,
            weekdays: [2],
          },
        }),
      }),
    );

    await service.applyPlan({ accessibleOwners: owners, clock, plan, taskId: 'task-1' });

    expect(spies.save).toHaveBeenCalledWith(
      expect.objectContaining({ rule: { interval: 1, unit: 'WEEK' } }),
    );
  });

  it('SHOULD refuse a plan on an archived routine or task with reason ROUTINE_ARCHIVED', async () => {
    const service = await setup();

    spies.context.mockResolvedValue(
      context({ routine: routineFixture({ archivedAt: new Date('2027-01-01T00:00:00.000Z') }) }),
    );

    await expect(
      service.applyPlan({ accessibleOwners: owners, clock, plan, taskId: 'task-1' }),
    ).rejects.toMatchObject({
      response: { code: 'EXPENSE_PLAN_NOT_ALLOWED', reason: 'ROUTINE_ARCHIVED' },
    });
  });
});

describe('RoutineTaskExpenseService.syncAfterTaskWrite', () => {
  it('SHOULD do nothing (and read nothing else) for a task without an active plan', async () => {
    const service = await setup();

    spies.find.mockResolvedValue(new Map());
    await service.syncAfterTaskWrite({ accessibleOwners: owners, clock, taskId: 'task-1' });

    expect(spies.context).not.toHaveBeenCalled();
    expect(spies.sync).not.toHaveBeenCalled();
  });

  it('SHOULD re-sync the series from the task schedule', async () => {
    const service = await setup();

    await service.syncAfterTaskWrite({ accessibleOwners: owners, clock, taskId: 'task-1' });

    expect(spies.sync).toHaveBeenCalledWith({
      rule: { interval: 6, unit: 'MONTH' },
      schedule: {
        mode: 'FROM_LAST_DONE',
        openDate: '2027-03-12',
        taskEndDate: null,
        taskStartDate: '2027-03-12',
      },
      taskId: 'task-1',
    });
  });

  it('SHOULD answer EXPENSE_PLAN_REMOVE_FIRST WHEN the task is no longer eligible, AND stay quiet in a mark', async () => {
    const service = await setup();

    spies.context.mockResolvedValue(
      context({ task: taskFixture({ frequency: { kind: RoutineFrequencyKind.ONCE } }) }),
    );

    await expect(
      service.syncAfterTaskWrite({ accessibleOwners: owners, clock, taskId: 'task-1' }),
    ).rejects.toMatchObject({ response: { code: 'EXPENSE_PLAN_REMOVE_FIRST' } });
    await expect(
      service.syncAfterTaskWrite({
        accessibleOwners: owners,
        clock,
        strict: false,
        taskId: 'task-1',
      }),
    ).resolves.toBeUndefined();
    expect(spies.sync).not.toHaveBeenCalled();
  });
});

describe('RoutineTaskExpenseService marks', () => {
  const done = { doneOn: '2027-03-12', status: RoutineMarkStatus.DONE };
  const base = {
    accessibleOwners: owners,
    active: true,
    clock,
    dueDate: '2027-03-12',
    mark: done,
    openDate: '2027-03-12',
    previous: null,
    taskId: 'task-1',
  };

  it('SHOULD read nothing but the plan WHEN the task has none', async () => {
    const service = await setup();

    spies.find.mockResolvedValue(new Map());

    await expect(
      service.beforeMark({ accessibleOwners: owners, clock, taskId: 'task-1' }),
    ).resolves.toEqual({ active: false, openDate: null });
    expect(spies.context).not.toHaveBeenCalled();
  });

  it('SHOULD confirm the open occurrence on a DONE of the open date, store the row AND re-sync', async () => {
    const service = await setup();

    await expect(
      service.beforeMark({ accessibleOwners: owners, clock, taskId: 'task-1' }),
    ).resolves.toEqual({
      active: true,
      openDate: '2027-03-12',
    });

    const result = await service.applyMark(base);

    expect(spies.confirm).toHaveBeenCalledWith({
      accessibleOwners: owners,
      doneOn: '2027-03-12',
      taskId: 'task-1',
      today: '2027-03-12',
    });
    expect(spies.setRow).toHaveBeenCalledWith({
      accessibleOwners: owners,
      dueDate: '2027-03-12',
      expenseRowId: 'row-1',
      taskId: 'task-1',
    });
    expect(spies.sync).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      expense: { currency: 'BRL', date: '2027-03-12', rowId: 'row-1', value: 35_000 },
    });
  });

  it('SHOULD create no expense for a DONE on another due date', async () => {
    const service = await setup();

    const result = await service.applyMark({ ...base, openDate: '2027-09-12' });

    expect(spies.confirm).not.toHaveBeenCalled();
    expect(result).toEqual({});
    expect(spies.sync).toHaveBeenCalledTimes(1);
  });

  it('SHOULD record no row and answer no expense WHEN the open occurrence already was a real row', async () => {
    const service = await setup();

    spies.confirm.mockResolvedValue({ reused: true });

    const result = await service.applyMark(base);

    expect(spies.setRow).not.toHaveBeenCalled();
    expect(result).toEqual({});
  });

  it('SHOULD create no second row for a repeated DONE of the same day', async () => {
    const service = await setup();

    await service.applyMark({
      ...base,
      openDate: '2027-09-12',
      previous: { doneOn: '2027-03-12', expenseRowId: 'row-1', status: RoutineMarkStatus.DONE },
    });

    expect(spies.deleteRow).not.toHaveBeenCalled();
    expect(spies.confirm).not.toHaveBeenCalled();
  });

  it('SHOULD create no expense on SKIPPED, delete the row a DONE made AND re-sync', async () => {
    const service = await setup();

    const result = await service.applyMark({
      ...base,
      mark: { doneOn: '2027-03-12', status: RoutineMarkStatus.SKIPPED },
      openDate: '2027-09-12',
      previous: { doneOn: '2027-03-12', expenseRowId: 'row-1', status: RoutineMarkStatus.DONE },
    });

    expect(spies.deleteRow).toHaveBeenCalledWith({
      accessibleOwners: owners,
      rowId: 'row-1',
      today: '2027-03-12',
    });
    expect(spies.setRow).toHaveBeenCalledWith(expect.objectContaining({ expenseRowId: null }));
    expect(spies.confirm).not.toHaveBeenCalled();
    expect(spies.sync).toHaveBeenCalledTimes(1);
    expect(result).toEqual({});
  });

  it('SHOULD reopen and confirm again WHEN a DONE changes its done day (the old row goes first)', async () => {
    const service = await setup();
    const order: string[] = [];

    spies.deleteRow.mockImplementation(async () => order.push('delete'));
    spies.sync.mockImplementation(async (input: { schedule: { openDate: string } }) =>
      order.push(`sync ${input.schedule.openDate}`),
    );
    spies.confirm.mockImplementation(async () => {
      order.push('confirm');

      return { currency: 'BRL', date: '2027-03-10', reused: false, rowId: 'row-2', value: 35_000 };
    });

    await service.applyMark({
      ...base,
      mark: { doneOn: '2027-03-10', status: RoutineMarkStatus.DONE },
      openDate: '2027-09-10',
      previous: { doneOn: '2027-03-12', expenseRowId: 'row-1', status: RoutineMarkStatus.DONE },
    });

    expect(order).toEqual(['delete', 'sync 2027-03-12', 'confirm', 'sync 2027-03-12']);
  });

  it('SHOULD let a paid row refuse the change (the error goes up, nothing else is written)', async () => {
    const service = await setup();

    spies.deleteRow.mockRejectedValue(new Error('EXPENSE_ROW_PAID'));

    await expect(
      service.applyMark({
        ...base,
        mark: { doneOn: '2027-03-12', status: RoutineMarkStatus.SKIPPED },
        previous: { doneOn: '2027-03-12', expenseRowId: 'row-1', status: RoutineMarkStatus.DONE },
      }),
    ).rejects.toThrow('EXPENSE_ROW_PAID');
    expect(spies.sync).not.toHaveBeenCalled();
  });

  it('SHOULD only give back the row of a mark WHEN the task has no active plan any more', async () => {
    const service = await setup();

    await service.applyMark({
      ...base,
      active: false,
      mark: { doneOn: '2027-03-12', status: RoutineMarkStatus.SKIPPED },
      previous: { doneOn: '2027-03-12', expenseRowId: 'row-1', status: RoutineMarkStatus.DONE },
    });

    expect(spies.deleteRow).toHaveBeenCalledTimes(1);
    expect(spies.sync).not.toHaveBeenCalled();
    expect(spies.confirm).not.toHaveBeenCalled();
  });

  it('SHOULD delete the row of an undone mark AND re-sync, or just re-sync WHEN the mark had none', async () => {
    const service = await setup();

    await service.applyUndo({
      accessibleOwners: owners,
      clock,
      expenseRowId: 'row-1',
      taskId: 'task-1',
    });
    expect(spies.deleteRow).toHaveBeenCalledWith({
      accessibleOwners: owners,
      rowId: 'row-1',
      today: '2027-03-12',
    });
    expect(spies.sync).toHaveBeenCalledTimes(1);

    spies.deleteRow.mockClear();
    await service.applyUndo({
      accessibleOwners: owners,
      clock,
      expenseRowId: null,
      taskId: 'task-1',
    });
    expect(spies.deleteRow).not.toHaveBeenCalled();
  });
});

describe('RoutineTaskExpenseService reads and ends', () => {
  it('SHOULD read nothing for no tasks AND map an active plan and an ended one with its reason', async () => {
    const service = await setup();

    await expect(service.plansForTasks([])).resolves.toEqual(new Map());
    expect(spies.find).not.toHaveBeenCalled();

    const ended = new RecurrenceEntityFixture()
      .withFields({
        routineEndedReason: 'SOURCE_ARCHIVED',
        routineTaskId: 'task-2',
        status: 'ENDED' as never,
      })
      .build();

    spies.find.mockResolvedValue(
      new Map([
        ['task-1', active],
        ['task-2', ended],
      ]),
    );

    const plans = await service.plansForTasks(['task-1', 'task-2']);

    expect(plans.get('task-1')).toMatchObject({
      nextDate: active.nextOccurrenceDate,
      status: 'ACTIVE',
    });
    expect(plans.get('task-1')).not.toHaveProperty('endedReason');
    expect(plans.get('task-2')).toMatchObject({
      endedReason: 'SOURCE_ARCHIVED',
      nextDate: null,
      status: 'ENDED',
    });
    expect(spies.find).toHaveBeenCalledTimes(1);
  });

  it('SHOULD default the reason of an ended plan to PLAN_REMOVED', () => {
    expect(
      toPlanOutput(new RecurrenceEntityFixture().withFields({ status: 'ENDED' as never }).build()),
    ).toMatchObject({ endedReason: 'PLAN_REMOVED' });
  });

  it('SHOULD end by task or routine AND pass release through', async () => {
    const service = await setup();

    spies.end.mockResolvedValue({ ended: 2 });

    await expect(service.endForTask(['task-1'], 'TASK_ARCHIVED')).resolves.toBe(2);
    await expect(service.endForRoutine('routine-1', 'OWNER_MOVED', true)).resolves.toBe(2);
    expect(spies.end).toHaveBeenNthCalledWith(1, {
      reason: 'TASK_ARCHIVED',
      release: false,
      taskIds: ['task-1'],
    });
    expect(spies.end).toHaveBeenNthCalledWith(2, {
      reason: 'OWNER_MOVED',
      release: true,
      routineIds: ['routine-1'],
    });
  });

  it('SHOULD answer the task of a plan-only write AND refuse an archived family or routine', async () => {
    const service = await setup();

    await expect(
      service.writableTask({ accessibleOwners: owners, clock, taskId: 'task-1' }),
    ).resolves.toMatchObject({ id: 'task-1' });

    spies.context.mockResolvedValue(
      context({ routine: routineFixture({ archivedAt: new Date('2027-01-01T00:00:00.000Z') }) }),
    );
    await expect(
      service.writableTask({ accessibleOwners: owners, clock, taskId: 'task-1' }),
    ).rejects.toMatchObject({ response: { reason: 'ROUTINE_ARCHIVED' } });

    spies.context.mockResolvedValue(context());
    await expect(
      service.writableTask({
        accessibleOwners: [{ archived: true, owner: 'USER', ownerId: 'user-1' }] as never,
        clock,
        taskId: 'task-1',
      }),
    ).rejects.toThrow();
  });
});
