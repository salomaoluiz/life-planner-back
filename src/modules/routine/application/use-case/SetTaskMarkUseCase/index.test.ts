import { routineFixture, taskFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  RecurrenceUnit,
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineSkipReasonKey,
} from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { calls, setup, spies, tx } from './index.mocks';

const clock = { minutes: 600, today: '2026-12-21' };
const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const loadMemberIds = jest.fn();
const base = {
  accessibleOwners,
  clock,
  dueDate: '2026-12-21',
  loadMemberIds,
  taskId: 'task-1',
  userId: 'user-1',
};
const daily: Pick<RoutineTaskEntity, 'frequency' | 'startDate'> = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-01-01',
};
const weekly: Pick<RoutineTaskEntity, 'frequency' | 'startDate'> = {
  frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 },
  startDate: '2026-12-01',
};

async function codeOf(work: Promise<unknown>): Promise<unknown> {
  try {
    await work;
  } catch (error) {
    return (error as { getResponse?: () => { code?: string } }).getResponse?.().code ?? error;
  }

  return undefined;
}
function found(task = taskFixture(daily), routine = routineFixture()) {
  spies.findTaskForMark.mockResolvedValue({ routine, task });
}

describe('SetTaskMarkUseCase', () => {
  beforeEach(() => {
    loadMemberIds.mockResolvedValue(['user-1', 'user-2']);
  });

  it('SHOULD create a DONE mark as the user with the deterministic id AND today as doneOn', async () => {
    found();

    const result = await setup.execute({ ...base, status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        doneById: 'user-1',
        doneOn: '2026-12-21',
        dueDate: '2026-12-21',
        markedById: 'user-1',
        status: 'DONE',
        taskId: 'task-1',
      }),
    );
    expect(result.state).toBe('DONE');
    expect(result.week).toBeNull();
  });

  it('SHOULD replace a DONE with a SKIPPED, clearing the done-by AND keeping the trimmed reason', async () => {
    found();

    await setup.execute({ ...base, status: 'DONE' });
    await setup.execute({
      ...base,
      skipReason: '  later  ',
      skipReasonKey: RoutineSkipReasonKey.NO_TIME,
      status: 'SKIPPED',
    });
    await setup.execute({ ...base, status: 'DONE' });

    expect(
      tx.upsert.mock.calls.map(([write]) => [write.status, write.doneById, write.skipReason]),
    ).toEqual([
      ['DONE', 'user-1', null],
      ['SKIPPED', null, 'later'],
      ['DONE', 'user-1', null],
    ]);
  });

  it('SHOULD store doneOn before the due date for a mark ahead', async () => {
    found();

    await setup.execute({ ...base, dueDate: '2026-12-24', status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ doneOn: '2026-12-21', dueDate: '2026-12-24' }),
    );
  });

  it('SHOULD accept a ONCE occurrence 20 days ago', async () => {
    found(taskFixture({ frequency: { kind: RoutineFrequencyKind.ONCE }, startDate: '2026-12-01' }));

    await expect(
      setup.execute({ ...base, dueDate: '2026-12-01', status: 'DONE' }),
    ).resolves.toMatchObject({ state: 'DONE' });
  });

  it('SHOULD answer the errors in order of precedence', async () => {
    spies.findTaskForMark.mockResolvedValue(null);
    await expect(setup.execute({ ...base, status: 'DONE' })).rejects.toMatchObject({ status: 404 });

    found(taskFixture(daily), routineFixture({ ownerId: 'other' }));
    await expect(setup.execute({ ...base, status: 'DONE' })).rejects.toMatchObject({ status: 404 });

    found(taskFixture(daily), routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }));
    await expect(setup.execute({ ...base, status: 'DONE' })).rejects.toMatchObject({ status: 422 });

    found(taskFixture(daily), routineFixture({ archivedAt: new Date() }));
    expect(await codeOf(setup.execute({ ...base, status: 'DONE' }))).toBe(
      RoutineErrorCode.ROUTINE_ARCHIVED,
    );

    found(taskFixture({ ...daily, archivedAt: new Date() }));
    expect(await codeOf(setup.execute({ ...base, status: 'DONE' }))).toBe(
      RoutineErrorCode.TASK_ARCHIVED,
    );

    found();
    expect(await codeOf(setup.execute({ ...base, dueDate: '2026-12-29', status: 'DONE' }))).toBe(
      RoutineErrorCode.MARK_DATE_OUT_OF_RANGE,
    );

    found(
      taskFixture({
        ...daily,
        frequency: { interval: 2, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
        startDate: '2026-12-20',
      }),
    );
    expect(await codeOf(setup.execute({ ...base, status: 'DONE' }))).toBe(
      RoutineErrorCode.MARK_DATE_NOT_DUE,
    );
    expect(tx.upsert).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a personal doneById of another user AND a family non-member', async () => {
    found();
    expect(await codeOf(setup.execute({ ...base, doneById: 'user-2', status: 'DONE' }))).toBe(
      RoutineErrorCode.MARK_DONE_BY_INVALID,
    );

    found(taskFixture(daily), routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));
    expect(await codeOf(setup.execute({ ...base, doneById: 'user-3', status: 'DONE' }))).toBe(
      RoutineErrorCode.MARK_DONE_BY_INVALID,
    );
    await setup.execute({ ...base, doneById: 'user-2', status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ doneById: 'user-2', markedById: 'user-1' }),
    );
  });

  it('SHOULD refuse a 201 character reason AND doneById on a skip', async () => {
    found();

    expect(
      await codeOf(setup.execute({ ...base, skipReason: 'a'.repeat(201), status: 'SKIPPED' })),
    ).toBe(RoutineErrorCode.SKIP_REASON_TOO_LONG);
    await expect(
      setup.execute({ ...base, doneById: 'user-1', status: 'SKIPPED' } as never),
    ).rejects.toMatchObject({ details: expect.any(Array) });
  });

  it('SHOULD count the week target INSIDE the lock AND refuse the third DONE', async () => {
    found(taskFixture(weekly));
    tx.countDoneInRange.mockImplementationOnce(async () => {
      calls.push('count');

      return 1;
    });

    const second = await setup.execute({ ...base, status: 'DONE' });

    expect(second.week).toEqual({ done: 2, target: 2 });
    expect(calls).toEqual(['lock', 'count', 'upsert']);

    tx.countDoneInRange.mockResolvedValue(2);
    expect(await codeOf(setup.execute({ ...base, status: 'DONE' }))).toBe(
      RoutineErrorCode.WEEK_TARGET_REACHED,
    );
    expect(tx.countDoneInRange).toHaveBeenCalledWith(
      'task-1',
      '2026-12-21',
      '2026-12-27',
      '2026-12-21',
    );
  });

  it('SHOULD let a skip pass at the target AND never count it', async () => {
    found(taskFixture(weekly));
    tx.countDoneInRange.mockResolvedValue(2);

    const result = await setup.execute({ ...base, status: 'SKIPPED' });

    expect(result.week).toEqual({ done: 2, target: 2 });
    expect(result.state).toBe('SKIPPED');
  });

  it('SHOULD refuse to create a mark on a date the edited frequency no longer holds', async () => {
    found(markedAgainst());
    expect(await codeOf(setup.execute({ ...base, status: 'DONE' }))).toBe(
      RoutineErrorCode.MARK_DATE_NOT_DUE,
    );
  });
});

function markedAgainst() {
  return taskFixture({
    frequency: { interval: 2, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    startDate: '2026-12-20',
  });
}
