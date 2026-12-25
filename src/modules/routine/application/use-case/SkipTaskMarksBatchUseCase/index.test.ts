import {
  rotationOf,
  routineFixture,
  taskFixture,
} from '@routine/domain/entity/mocks/routine.fixture';
import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import {
  RecurrenceUnit,
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineScheduleMode,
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
const base = {
  accessibleOwners,
  clock,
  dueDates: ['2026-12-18', '2026-12-19'],
  taskId: 'task-1',
  userId: 'user-1',
};
const daily: Pick<RoutineTaskEntity, 'frequency' | 'startDate'> = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-01-01',
};
const family = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });

async function codeOf(work: Promise<unknown>): Promise<unknown> {
  try {
    await work;
  } catch (error) {
    const response = (error as { getResponse?: () => Record<string, unknown> }).getResponse?.();

    return response ? { code: response.code, details: response.details } : error;
  }

  return undefined;
}
function found(task = taskFixture(daily), routine = routineFixture()) {
  spies.findTaskForMark.mockResolvedValue({ routine, task });
}

describe('SkipTaskMarksBatchUseCase', () => {
  it('SHOULD write two SKIPPED marks with ONE createMany AND ONE expire call, under the lock', async () => {
    found();

    const result = await setup.execute({
      ...base,
      skipReason: ' later ',
      skipReasonKey: RoutineSkipReasonKey.NO_TIME,
    });

    expect(calls).toEqual(['lock', 'createMany', 'expire']);
    expect(tx.createMany).toHaveBeenCalledTimes(1);
    expect(tx.createMany.mock.calls[0][0]).toEqual([
      expect.objectContaining({
        doneById: null,
        doneOn: '2026-12-21',
        dueDate: '2026-12-18',
        markedById: 'user-1',
        skipReason: 'later',
        skipReasonKey: RoutineSkipReasonKey.NO_TIME,
        status: 'SKIPPED',
        taskId: 'task-1',
        turnUserId: null,
        weight: null,
      }),
      expect.objectContaining({ dueDate: '2026-12-19', skipReason: 'later' }),
    ]);
    expect(tx.expireOpenRequestsOn).toHaveBeenCalledWith('task-1', base.dueDates);
    expect(result.map((item) => [item.dueDate, item.state, item.missedOn])).toEqual([
      ['2026-12-18', 'SKIPPED', null],
      ['2026-12-19', 'SKIPPED', null],
    ]);
  });

  it('SHOULD store the turn of a single assignee AND of a rotation, and the weight of a family task', async () => {
    found(taskFixture({ ...daily, assigneeIds: ['user-2'], weight: 4 }), family);
    await setup.execute(base);

    expect(tx.createMany.mock.calls[0][0]).toEqual([
      expect.objectContaining({ turnUserId: 'user-2', weight: 4 }),
      expect.objectContaining({ turnUserId: 'user-2', weight: 4 }),
    ]);

    found(
      taskFixture({
        ...daily,
        assignmentMode: RoutineAssignmentMode.ROTATION,
        rotation: rotationOf(['user-1', 'user-2']),
      }),
      family,
    );
    await setup.execute(base);

    // Anchor 2026-12-21 = user-1: the 19th is user-2 (-2 steps = even), the 18th is user-1... checked against the rotation.
    expect(
      tx.createMany.mock.calls[1][0].map((write: { turnUserId: string }) => write.turnUserId),
    ).toEqual(['user-2', 'user-1']);
  });

  it('SHOULD let an override of a date win AND read overrides only for a family task', async () => {
    found(taskFixture({ ...daily, assigneeIds: ['user-2'] }), family);
    tx.findOverrides.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-19', taskId: 'task-1', userId: 'user-3' }),
    ]);
    await setup.execute(base);

    expect(
      tx.createMany.mock.calls[0][0].map((write: { turnUserId: string }) => write.turnUserId),
    ).toEqual(['user-2', 'user-3']);

    found();
    tx.findOverrides.mockClear();
    await setup.execute(base);
    expect(tx.findOverrides).not.toHaveBeenCalled();
  });

  it('SHOULD store the turn of an override even when the family task has no owner of its own', async () => {
    found(taskFixture({ ...daily, assigneeIds: [] }), family);
    tx.findOverrides.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-19', taskId: 'task-1', userId: 'user-3' }),
    ]);
    await setup.execute(base);

    expect(
      tx.createMany.mock.calls[0][0].map(
        (write: { turnUserId: null | string }) => write.turnUserId,
      ),
    ).toEqual([null, 'user-3']);
  });

  it('SHOULD answer only the dates whose mark came back from the write', async () => {
    found();
    tx.createMany.mockImplementation(async (writes: { dueDate: string }[]) =>
      writes.slice(0, 1).map((write) => markFixture({ ...write })),
    );

    const result = await setup.execute(base);

    expect(result.map((item) => item.dueDate)).toEqual(['2026-12-18']);
  });

  it('SHOULD write nothing when one date was marked meanwhile (MARKED)', async () => {
    found();
    tx.findMany.mockResolvedValue([markFixture({ dueDate: '2026-12-19' })]);

    expect(await codeOf(setup.execute(base))).toEqual({
      code: 'MARK_NOT_ALLOWED',
      details: { dueDate: '2026-12-19', reason: 'MARKED' },
    });
    expect(tx.createMany).not.toHaveBeenCalled();
    expect(tx.expireOpenRequestsOn).not.toHaveBeenCalled();
  });

  it.each([
    ['NOT_OPEN', '2026-12-22', {}],
    ['OUT_OF_WINDOW', '2026-12-10', {}],
    [
      'NOT_DUE',
      '2026-12-18',
      { frequency: { interval: 2, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY } },
    ],
    [
      'NOT_DUE',
      '2026-12-19',
      { frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 } },
    ],
  ] as [string, string, Partial<RoutineTaskEntity>][])(
    'SHOULD refuse with %s for %s',
    async (reason, date, overrides) => {
      found(taskFixture({ ...daily, startDate: '2026-12-01', ...overrides }));

      expect(await codeOf(setup.execute({ ...base, dueDates: [date] }))).toEqual({
        code: 'MARK_NOT_ALLOWED',
        details: { dueDate: date, reason },
      });
      expect(tx.createMany).not.toHaveBeenCalled();
    },
  );

  it('SHOULD allow a ONCE occurrence older than the window', async () => {
    found(taskFixture({ frequency: { kind: RoutineFrequencyKind.ONCE }, startDate: '2026-11-20' }));

    const result = await setup.execute({ ...base, dueDates: ['2026-11-20'] });

    expect(result[0]).toMatchObject({ dueDate: '2026-11-20', missedOn: null, state: 'SKIPPED' });
  });

  it('SHOULD refuse an archived task, an archived family AND an unreadable task', async () => {
    found(taskFixture({ ...daily, archivedAt: new Date() }));
    expect(await codeOf(setup.execute(base))).toMatchObject({ code: 'TASK_ARCHIVED' });

    found(taskFixture(daily), routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-old' }));
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 422 });

    found(taskFixture(daily), routineFixture({ ownerId: 'someone-else' }));
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });
    spies.findTaskForMark.mockResolvedValue(null);
    await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });
  });

  it('SHOULD refuse a reason over 200 characters', async () => {
    found();

    expect(await codeOf(setup.execute({ ...base, skipReason: 'a'.repeat(201) }))).toMatchObject({
      code: 'SKIP_REASON_TOO_LONG',
    });
  });

  it('SHOULD refuse 0 dates, 15 dates AND duplicates in the schema', async () => {
    found();

    const fifteen = Array.from(
      { length: 15 },
      (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`,
    );

    await expect(setup.execute({ ...base, dueDates: [] })).rejects.toThrow();
    await expect(setup.execute({ ...base, dueDates: fifteen })).rejects.toThrow();
    await expect(
      setup.execute({ ...base, dueDates: ['2026-12-19', '2026-12-19'] }),
    ).rejects.toThrow();
    expect(spies.withTaskLock).not.toHaveBeenCalled();
  });
});

describe('SkipTaskMarksBatchUseCase counting from the last time done (spec 185)', () => {
  const floating = taskFixture({
    frequency: { interval: 3, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
    lastDoneBefore: '2026-08-12',
    scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
    startDate: '2026-08-12',
  });
  const input = { ...base, clock: { minutes: 600, today: '2026-12-24' } };

  beforeEach(() => {
    tx.findMany.mockResolvedValue([]);
    tx.findOverrides.mockResolvedValue([]);
    tx.latest.mockResolvedValue(null);
    found(floating);
  });

  it('SHOULD skip the open date, however old', async () => {
    const result = await setup.execute({ ...input, dueDates: ['2026-11-12'] });

    expect(result.map((item) => item.dueDate)).toEqual(['2026-11-12']);
    expect(tx.createMany).toHaveBeenCalledTimes(1);
  });

  it('SHOULD refuse more than one date AND a date that is not the open one', async () => {
    expect(
      await codeOf(setup.execute({ ...input, dueDates: ['2026-11-12', '2027-02-12'] })),
    ).toMatchObject({
      code: 'MARK_DATE_NOT_DUE',
    });
    expect(await codeOf(setup.execute({ ...input, dueDates: ['2026-12-01'] }))).toMatchObject({
      code: 'MARK_NOT_ALLOWED',
    });
  });
});
