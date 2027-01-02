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
  RoutineErrorCode,
  RoutineFrequencyKind,
  RoutineGoalUnit,
  RoutineScheduleMode,
  RoutineSkipReasonKey,
  RoutineStockMode,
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

  it('SHOULD report the mark it replaced (status, done day and the expense row) AND null on a first write (spec 188)', async () => {
    found();
    tx.find.mockResolvedValue(markFixture({ doneOn: '2026-12-20', expenseRowId: 'row-1' }));

    const replaced = await setup.execute({ ...base, status: 'SKIPPED' });

    expect(replaced.previousMark).toEqual({
      doneOn: '2026-12-20',
      expenseRowId: 'row-1',
      status: 'DONE',
    });

    tx.find.mockResolvedValue(null);
    expect((await setup.execute({ ...base, status: 'DONE' })).previousMark).toBeNull();
  });

  describe('weight (spec 176)', () => {
    const familyRoutine = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });

    it('SHOULD write the task weight on a family DONE AND on a skip', async () => {
      found(taskFixture({ ...daily, weight: 4 }), familyRoutine);

      const result = await setup.execute({ ...base, status: 'DONE' });
      await setup.execute({ ...base, status: 'SKIPPED' });

      expect(tx.upsert.mock.calls.map(([write]) => write.weight)).toEqual([4, 4]);
      expect(result.mark?.weight).toBe(4);
    });

    it('SHOULD write a null weight on a personal task', async () => {
      found(taskFixture({ ...daily, weight: 2 }));

      const result = await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ weight: null }));
      expect(result.mark?.weight).toBeNull();
    });

    it('SHOULD rewrite the weight on a replace after the task weight changed', async () => {
      found(taskFixture({ ...daily, weight: 3 }), familyRoutine);
      await setup.execute({ ...base, status: 'DONE' });

      found(taskFixture({ ...daily, weight: 5 }), familyRoutine);
      await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert.mock.calls.map(([write]) => write.weight)).toEqual([3, 5]);
    });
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

  describe('rotation (spec 175)', () => {
    // Mon/Wed/Fri [a, b, c] anchored Monday 2026-12-21: Wednesday 23 is b, Friday 25 is c.
    const rotating = taskFixture({
      assignmentMode: RoutineAssignmentMode.ROTATION,
      rotation: rotationOf(['user-1', 'user-2', 'user-3']),
    });
    const family = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });
    const wednesday = {
      ...base,
      clock: { minutes: 600, today: '2026-12-23' },
      dueDate: '2026-12-23',
    };

    it('SHOULD write the person whose turn it was when somebody else marks it', async () => {
      found(rotating, family);

      const result = await setup.execute({ ...wednesday, doneById: 'user-1', status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ doneById: 'user-1', turnUserId: 'user-2' }),
      );
      expect(result.turnUserId).toBe('user-2');
    });

    it('SHOULD keep the stored turn on a replace even if the rotation changed in between', async () => {
      found(rotating, family);
      tx.find.mockResolvedValue(markFixture({ dueDate: '2026-12-23', turnUserId: 'user-9' }));

      await setup.execute({ ...wednesday, status: 'SKIPPED' });
      await setup.execute({ ...wednesday, status: 'DONE' });

      for (const [write] of tx.upsert.mock.calls) {
        expect(write.turnUserId).toBe('user-9');
      }
    });

    it('SHOULD compute the turn when the stored one is null (former member)', async () => {
      found(rotating, family);
      tx.find.mockResolvedValue(markFixture({ dueDate: '2026-12-23', turnUserId: null }));

      await setup.execute({ ...wednesday, status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ turnUserId: 'user-2' }));
    });

    it('SHOULD write a null turn on an ASSIGNEES task', async () => {
      found(taskFixture(daily), family);

      await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ turnUserId: null }));
    });

    it('SHOULD not move the next turn when the occurrence is skipped or done', async () => {
      found(rotating, family);

      const done = await setup.execute({ ...wednesday, status: 'SKIPPED' });

      // Friday 25 is still c: the answer carries the next due day computed from the calendar.
      expect(done.rotationNext).toEqual({ date: '2026-12-25', userId: 'user-3' });
    });

    it('SHOULD store the override owner as the turn of a rotation occurrence (spec 177)', async () => {
      found(rotating, family);
      tx.findOverride.mockResolvedValue(
        overrideFixture({ dueDate: '2026-12-23', taskId: 'task-1', userId: 'user-3' }),
      );

      const result = await setup.execute({ ...wednesday, doneById: 'user-1', status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ turnUserId: 'user-3' }));
      expect(result.ownerUserId).toBe('user-3');
      expect(result.override).toMatchObject({ userId: 'user-3' });
    });

    it('SHOULD store the override owner for a single assignee AND the assignee without an override (spec 178)', async () => {
      found(taskFixture({ ...daily, assigneeIds: ['user-1'] }), family);
      tx.findOverride.mockResolvedValue(overrideFixture({ taskId: 'task-1', userId: 'user-2' }));
      await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert).toHaveBeenLastCalledWith(expect.objectContaining({ turnUserId: 'user-2' }));

      tx.findOverride.mockResolvedValue(null);
      await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert).toHaveBeenLastCalledWith(expect.objectContaining({ turnUserId: 'user-1' }));
    });

    it('SHOULD store the assignee as turnUserId on a single-assignee family task', async () => {
      found(taskFixture({ ...daily, assigneeIds: ['user-2'] }), family);

      const result = await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ turnUserId: 'user-2' }));
      expect(result.turnUserId).toBe('user-2');
    });

    it('SHOULD keep null on a family task with several assignees', async () => {
      found(taskFixture({ ...daily, assigneeIds: ['user-1', 'user-2'] }), family);

      await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ turnUserId: null }));
    });

    it('SHOULD keep null on a personal task with one assignee', async () => {
      found(taskFixture({ ...daily, assigneeIds: ['user-1'] }), routineFixture());

      await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ turnUserId: null }));
    });

    it('SHOULD keep the turn stored at the first write when a single-assignee mark is replaced', async () => {
      found(taskFixture({ ...daily, assigneeIds: ['user-2'] }), family);
      tx.find.mockResolvedValue(markFixture({ dueDate: '2026-12-21', turnUserId: 'user-9' }));

      await setup.execute({ ...base, status: 'SKIPPED' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ turnUserId: 'user-9' }));
    });

    it('SHOULD keep the stored turn when a later override exists AND expire the open requests on done and on skip', async () => {
      found(rotating, family);
      tx.find.mockResolvedValue(markFixture({ dueDate: '2026-12-23', turnUserId: 'user-2' }));
      tx.findOverride.mockResolvedValue(
        overrideFixture({ dueDate: '2026-12-23', taskId: 'task-1', userId: 'user-3' }),
      );

      await setup.execute({ ...wednesday, status: 'DONE' });
      await setup.execute({ ...wednesday, status: 'SKIPPED' });

      for (const [write] of tx.upsert.mock.calls) {
        expect(write.turnUserId).toBe('user-2');
      }

      expect(tx.expireOpenRequests).toHaveBeenCalledTimes(2);
      expect(tx.expireOpenRequests).toHaveBeenCalledWith('task-1', '2026-12-23');
    });

    it('SHOULD answer the turn of the week for a TIMES_PER_WEEK rotation', async () => {
      const weeklyRotation = taskFixture({
        assignmentMode: RoutineAssignmentMode.ROTATION,
        frequency: { kind: RoutineFrequencyKind.TIMES_PER_WEEK, timesPerWeek: 2 },
        rotation: { ...rotationOf(['user-1', 'user-2']), unit: 'WEEK' as never },
        startDate: '2026-12-01',
      });

      found(weeklyRotation, family);

      // The week of 21 Dec is turn 0 of the anchor week: user-1.
      await setup.execute({ ...base, status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ turnUserId: 'user-1' }));
    });
  });
});

function markedAgainst() {
  return taskFixture({
    frequency: { interval: 2, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
    startDate: '2026-12-20',
  });
}

// Spec 185 (clock 2026-12-24): a task counting from the last time done, every 3 months, last done before 2026-08-12.
describe('SetTaskMarkUseCase counting from the last time done', () => {
  const today = { minutes: 600, today: '2026-12-24' };
  const floating = taskFixture({
    frequency: { interval: 3, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.MONTH },
    lastDoneBefore: '2026-08-12',
    scheduleMode: RoutineScheduleMode.FROM_LAST_DONE,
    startDate: '2026-08-12',
  });
  const input = {
    accessibleOwners,
    clock: today,
    dueDate: '2026-11-12',
    loadMemberIds,
    taskId: 'task-1',
    userId: 'user-1',
  };
  function latestMark(dueDate: string, overrides = {}) {
    return { ...markFixture({ doneOn: dueDate, dueDate, ...overrides }), closedSinceRotation: 0 };
  }

  beforeEach(() => {
    loadMemberIds.mockResolvedValue(['user-1']);
    tx.find.mockResolvedValue(null);
    tx.latest.mockResolvedValue(null);
    tx.previousTo.mockResolvedValue(null);
    found(floating);
  });

  it('SHOULD mark the open date 42 days late and answer the next date counted from today', async () => {
    const result = await setup.execute({ ...input, status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ doneOn: '2026-12-24', dueDate: '2026-11-12', note: null }),
    );
    expect(result.nextDueDate).toBe('2027-03-24');
  });

  it('SHOULD count from a done day up to 7 days back (AC 198)', async () => {
    const result = await setup.execute({ ...input, doneOn: '2026-12-20', status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ doneOn: '2026-12-20' }));
    expect(result.nextDueDate).toBe('2027-03-20');
  });

  it.each([
    ['more than 7 days back', '2026-12-10', null],
    ['in the future', '2026-12-25', null],
    ['before the previous anchor', '2026-12-22', '2026-12-23'],
  ])('SHOULD refuse a done day %s', async (_name, doneOn, anchor) => {
    tx.previousTo.mockResolvedValue(anchor === null ? null : markFixture({ doneOn: anchor }));

    expect(await codeOf(setup.execute({ ...input, doneOn, status: 'DONE' }))).toBe(
      RoutineErrorCode.DONE_ON_INVALID,
    );
  });

  it('SHOULD refuse a done day on a CALENDAR task', async () => {
    found(taskFixture(daily));

    expect(
      await codeOf(
        setup.execute({ ...input, doneOn: '2026-12-23', dueDate: '2026-12-24', status: 'DONE' }),
      ),
    ).toBe(RoutineErrorCode.DONE_ON_INVALID);
  });

  it('SHOULD refuse a projected date and accept the open date only (a new mark)', async () => {
    expect(await codeOf(setup.execute({ ...input, dueDate: '2026-12-20', status: 'DONE' }))).toBe(
      RoutineErrorCode.MARK_DATE_NOT_DUE,
    );
  });

  it('SHOULD answer the date after a skip counted from its due date and keep the last done (AC 200)', async () => {
    tx.latest.mockResolvedValue(latestMark('2026-12-24'));

    const result = await setup.execute({
      ...input,
      clock: { minutes: 0, today: '2027-03-25' },
      dueDate: '2027-03-24',
      status: 'SKIPPED',
    });

    expect(result.nextDueDate).toBe('2027-06-24');
  });

  it('SHOULD refuse to change an older mark and allow a note-only edit of it', async () => {
    tx.latest.mockResolvedValue(latestMark('2027-03-24'));
    tx.find.mockResolvedValue(
      markFixture({ doneOn: '2026-12-24', dueDate: '2026-12-24', note: 'old' }),
    );

    expect(
      await codeOf(setup.execute({ ...input, dueDate: '2026-12-24', status: 'SKIPPED' })),
    ).toBe(RoutineErrorCode.MARK_NOT_LATEST);
    expect(
      await codeOf(
        setup.execute({ ...input, doneOn: '2026-12-22', dueDate: '2026-12-24', status: 'DONE' }),
      ),
    ).toBe(RoutineErrorCode.MARK_NOT_LATEST);

    await setup.execute({ ...input, dueDate: '2026-12-24', note: 'new', status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ doneOn: '2026-12-24', dueDate: '2026-12-24', note: 'new' }),
    );
  });

  it('SHOULD refuse a note on a skip, a note over 200 characters and accept 200', async () => {
    expect(await codeOf(setup.execute({ ...input, note: 'x', status: 'SKIPPED' }))).toBe(
      RoutineErrorCode.NOTE_NOT_ALLOWED,
    );
    expect(await codeOf(setup.execute({ ...input, note: 'x'.repeat(201), status: 'DONE' }))).toBe(
      RoutineErrorCode.NOTE_TOO_LONG,
    );

    await setup.execute({ ...input, note: ` ${'x'.repeat(200)} `, status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ note: 'x'.repeat(200) }));
  });

  it('SHOULD keep the note on an idempotent re-PUT, clear it with null and drop it on a skip', async () => {
    tx.find.mockResolvedValue(
      markFixture({ doneOn: '2026-12-20', dueDate: '2026-11-12', note: 'kept' }),
    );
    tx.latest.mockResolvedValue(latestMark('2026-11-12'));

    await setup.execute({ ...input, status: 'DONE' });
    await setup.execute({ ...input, note: null, status: 'DONE' });
    await setup.execute({ ...input, status: 'SKIPPED' });

    expect(tx.upsert.mock.calls.map(([write]) => [write.status, write.note, write.doneOn])).toEqual(
      [
        ['DONE', 'kept', '2026-12-20'],
        ['DONE', null, '2026-12-20'],
        ['SKIPPED', null, '2026-12-24'],
      ],
    );
  });

  it('SHOULD accept a note on a CALENDAR task', async () => {
    found(taskFixture(daily));

    await setup.execute({ ...input, dueDate: '2026-12-24', note: 'ok', status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ note: 'ok' }));
  });
});

describe('SetTaskMarkUseCase stock consumption plan (spec 186)', () => {
  const links = [
    { itemId: 'item-a', position: 0, quantity: 0.2, unit: 'kilogram' as const },
    { itemId: 'item-b', position: 1, quantity: 1, unit: 'unit' as const },
  ];
  const linked = taskFixture({ ...daily, stockLinks: links, stockMode: RoutineStockMode.ASK });

  beforeEach(() => {
    loadMemberIds.mockResolvedValue(['user-1']);
  });

  it('SHOULD plan the link quantities on none -> DONE and store a new gesture on the mark (AC 161)', async () => {
    found(linked);
    tx.find.mockResolvedValue(null);

    const result = await setup.execute({ ...base, status: 'DONE' });

    expect(result.stock.consumes).toEqual([
      { itemId: 'item-a', linkUnit: 'kilogram', quantity: 0.2 },
      { itemId: 'item-b', linkUnit: 'unit', quantity: 1 },
    ]);
    expect(result.stock.gestureId).toEqual(expect.any(String));
    expect(tx.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ stockGestureId: result.stock.gestureId }),
    );
    expect(result.stock).toMatchObject({ links, mode: 'ASK', revertGestureId: null });
  });

  it('SHOULD consume the chosen quantity and skip the item the user skipped (AC 164)', async () => {
    found(linked);
    tx.find.mockResolvedValue(null);

    const result = await setup.execute({
      ...base,
      consumption: [
        { itemId: 'item-a', quantity: 0.03 },
        { itemId: 'item-b', skip: true },
      ],
      status: 'DONE',
    });

    expect(result.stock.consumes).toEqual([
      { itemId: 'item-a', linkUnit: 'kilogram', quantity: 0.03 },
    ]);
    expect(result.stock.skipped).toEqual([{ itemId: 'item-b', reason: 'USER' }]);
  });

  it('SHOULD plan nothing and keep the gesture on DONE -> DONE (AC 167)', async () => {
    found(linked);
    tx.find.mockResolvedValue(markFixture({ stockGestureId: 'gesture-1' }));

    const result = await setup.execute({ ...base, note: 'again', status: 'DONE' });

    expect(result.stock).toMatchObject({ consumes: [], gestureId: null, revertGestureId: null });
    expect(tx.upsert.mock.calls[0][0].stockGestureId).toBeUndefined();
  });

  it('SHOULD revert the stored gesture and clear it on DONE -> SKIPPED (AC 162)', async () => {
    found(linked);
    tx.find.mockResolvedValue(markFixture({ stockGestureId: 'gesture-1' }));

    const result = await setup.execute({ ...base, status: 'SKIPPED' });

    expect(result.stock.revertGestureId).toBe('gesture-1');
    expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ stockGestureId: null }));
  });

  it('SHOULD refuse an item that is not linked, even on a task without links', async () => {
    found(linked);
    tx.find.mockResolvedValue(null);

    expect(
      await codeOf(setup.execute({ ...base, consumption: [{ itemId: 'item-z' }], status: 'DONE' })),
    ).toBe(RoutineErrorCode.CONSUMPTION_ITEM_NOT_LINKED);

    found();

    expect(
      await codeOf(setup.execute({ ...base, consumption: [{ itemId: 'item-a' }], status: 'DONE' })),
    ).toBe(RoutineErrorCode.CONSUMPTION_ITEM_NOT_LINKED);
  });

  it('SHOULD refuse an invalid quantity and answer an empty plan for a task without links', async () => {
    found(linked);
    tx.find.mockResolvedValue(null);

    expect(
      await codeOf(
        setup.execute({
          ...base,
          consumption: [{ itemId: 'item-b', quantity: 1.5 }],
          status: 'DONE',
        }),
      ),
    ).toBe(RoutineErrorCode.STOCK_QUANTITY_INVALID);

    found();

    const result = await setup.execute({ ...base, status: 'DONE' });

    expect(result.stock).toMatchObject({ consumes: [], gestureId: null, links: [] });
  });

  // Spec 189: points on the mark.
  describe('points (spec 189)', () => {
    const familyRoutine = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });
    const on = { enabled: true, goalPoints: null, goalReachedMonth: null, goalReward: null };

    beforeEach(() => {
      loadMemberIds.mockResolvedValue(['user-1', 'user-2']);
    });

    const goal = {
      enabled: true,
      goalPoints: 1500,
      goalReachedMonth: null,
      goalReward: 'Dinner out',
    };

    function pointsOf(): unknown {
      return tx.upsert.mock.calls[tx.upsert.mock.calls.length - 1]?.[0].points;
    }

    it('SHOULD store no points while the family has points off AND for a personal routine', async () => {
      found(taskFixture({ ...daily, weight: 3 }), familyRoutine);
      tx.find.mockResolvedValue(null);
      tx.findPointsSettings.mockResolvedValue({ ...on, enabled: false });
      await setup.execute({ ...base, status: 'DONE' });

      expect(pointsOf()).toBeNull();

      found(taskFixture({ ...daily, weight: 3 }));
      await setup.execute({ ...base, status: 'DONE' });

      expect(pointsOf()).toBeNull();
      expect(tx.findPointsSettings).toHaveBeenCalledTimes(1);
    });

    it('SHOULD store 20 for a Medium family task to the doer AND 5/10/35/50 for the other weights', async () => {
      tx.find.mockResolvedValue(null);
      tx.findPointsSettings.mockResolvedValue(on);

      for (const [weight, expected] of [
        [1, 5],
        [2, 10],
        [3, 20],
        [4, 35],
        [5, 50],
      ]) {
        found(taskFixture({ ...daily, weight }), familyRoutine);
        await setup.execute({ ...base, status: 'DONE' });

        expect(pointsOf()).toBe(expected);
      }
    });

    it('SHOULD give the points to the member the mark is made by', async () => {
      found(taskFixture({ ...daily, weight: 3 }), familyRoutine);
      tx.find.mockResolvedValue(null);
      tx.findPointsSettings.mockResolvedValue(on);
      await setup.execute({ ...base, doneById: 'user-2', status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ doneById: 'user-2', points: 20 }),
      );
    });

    it('SHOULD keep the stored points on a DONE written again AND after the weight changed', async () => {
      found(taskFixture({ ...daily, weight: 5 }), familyRoutine);
      tx.find.mockResolvedValue(markFixture({ doneById: 'user-1', points: 20, weight: 3 }));
      tx.findPointsSettings.mockResolvedValue(on);
      await setup.execute({ ...base, doneById: 'user-2', status: 'DONE' });

      expect(tx.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ doneById: 'user-2', points: 20 }),
      );
    });

    it('SHOULD NOT earn on a DONE written again WHEN the first one was written with points off', async () => {
      found(taskFixture({ ...daily, weight: 3 }), familyRoutine);
      tx.find.mockResolvedValue(markFixture({ points: null }));
      tx.findPointsSettings.mockResolvedValue(on);
      await setup.execute({ ...base, status: 'DONE' });

      expect(pointsOf()).toBeNull();
    });

    it('SHOULD remove the points WHEN a DONE becomes SKIPPED', async () => {
      found(taskFixture({ ...daily, weight: 3 }), familyRoutine);
      tx.find.mockResolvedValue(markFixture({ points: 20 }));
      await setup.execute({
        ...base,
        skipReasonKey: RoutineSkipReasonKey.NO_TIME,
        status: 'SKIPPED',
      });

      expect(pointsOf()).toBeNull();
      expect(tx.findPointsSettings).not.toHaveBeenCalled();
    });

    it('SHOULD report the goal WHEN a mark of 20 takes the family from 1,480 to 1,500', async () => {
      found(taskFixture({ ...daily, weight: 3 }), familyRoutine);
      tx.find.mockResolvedValue(null);
      tx.findPointsSettings.mockResolvedValue(goal);
      tx.sumFamilyPointsInMonth.mockResolvedValue(1480);

      const result = await setup.execute({ ...base, status: 'DONE' });

      expect(result.goalReached).toEqual({
        earned: 1500,
        familyId: 'fam-1',
        goalPoints: 1500,
        month: '2026-12',
        reward: 'Dinner out',
      });
      expect(tx.sumFamilyPointsInMonth).toHaveBeenCalledWith('fam-1', '2026-12', {
        dueDate: '2026-12-21',
        taskId: 'task-1',
      });
      expect(tx.markGoalReached).toHaveBeenCalledWith('fam-1', '2026-12');
    });

    it('SHOULD report nothing WHEN the goal is not reached OR the month was already reached OR the write lost the race', async () => {
      found(taskFixture({ ...daily, weight: 3 }), familyRoutine);
      tx.find.mockResolvedValue(null);
      tx.findPointsSettings.mockResolvedValue(goal);
      tx.sumFamilyPointsInMonth.mockResolvedValue(1400);

      expect((await setup.execute({ ...base, status: 'DONE' })).goalReached).toBeUndefined();

      tx.sumFamilyPointsInMonth.mockResolvedValue(1480);
      tx.findPointsSettings.mockResolvedValue({ ...goal, goalReachedMonth: '2026-12' });

      expect((await setup.execute({ ...base, status: 'DONE' })).goalReached).toBeUndefined();
      expect(tx.markGoalReached).not.toHaveBeenCalled();

      tx.findPointsSettings.mockResolvedValue(goal);
      tx.markGoalReached.mockResolvedValue(false);

      expect((await setup.execute({ ...base, status: 'DONE' })).goalReached).toBeUndefined();
    });
  });

  describe('comment (spec 190)', () => {
    const familyRoutine = routineFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' });

    beforeEach(() => {
      loadMemberIds.mockResolvedValue(['user-1', 'user-2']);
    });

    it('SHOULD write a skip together with its comment AND return the comment', async () => {
      found();

      const result = await setup.execute({
        ...base,
        comment: { body: 'sem tempo' },
        status: 'SKIPPED',
      });

      expect(tx.createComment).toHaveBeenCalledWith({
        authorId: 'user-1',
        body: 'sem tempo',
        dueDate: '2026-12-21',
        mentions: [],
        taskId: 'task-1',
      });
      expect(calls.indexOf('upsert')).toBeLessThan(tx.createComment.mock.invocationCallOrder[0]);
      expect(result.comment?.id).toBe('comment-1');
    });

    it('SHOULD write nothing when the body sends no comment', async () => {
      found();

      const result = await setup.execute({ ...base, status: 'DONE' });

      expect(tx.createComment).not.toHaveBeenCalled();
      expect(result.comment).toBeUndefined();
    });

    it('SHOULD refuse a 501-char comment before any write (COMMENT_INVALID)', async () => {
      found();

      expect(
        await codeOf(
          setup.execute({ ...base, comment: { body: 'a'.repeat(501) }, status: 'SKIPPED' }),
        ),
      ).toBe(RoutineErrorCode.COMMENT_INVALID);
      expect(spies.withTaskLock).not.toHaveBeenCalled();
      expect(tx.upsert).not.toHaveBeenCalled();
    });

    it('SHOULD refuse a mention in a personal routine AND keep the family mentions', async () => {
      found();

      expect(
        await codeOf(
          setup.execute({
            ...base,
            comment: { body: 'oi @{user-2}' },
            loadNames: async () => ({ 'user-2': 'Ana' }),
            status: 'DONE',
          }),
        ),
      ).toBe(RoutineErrorCode.MENTION_NOT_ALLOWED);
      expect(tx.upsert).not.toHaveBeenCalled();

      found(taskFixture(daily), familyRoutine);
      await setup.execute({
        ...base,
        comment: { body: 'oi @{user-2}' },
        loadNames: async () => ({ 'user-2': 'Ana' }),
        status: 'DONE',
      });

      expect(tx.createComment).toHaveBeenCalledWith(
        expect.objectContaining({ mentions: ['user-2'] }),
      );
    });
  });
});

describe('SetTaskMarkUseCase goal tasks (spec 191)', () => {
  function goalTask() {
    return taskFixture({
      ...daily,
      goal: { amountCents: 800, stepCents: 100, unit: RoutineGoalUnit.GLASSES, unitLabel: null },
    });
  }

  beforeEach(() => {
    found(goalTask());
    tx.find.mockResolvedValue(null);
    tx.upsert.mockImplementation(async (write: object) => markFixture({ ...write }));
  });

  it('SHOULD refuse a manual DONE with GOAL_TASK_USE_ENTRIES', async () => {
    expect(await codeOf(setup.execute({ ...base, status: 'DONE' }))).toBe(
      RoutineErrorCode.GOAL_TASK_USE_ENTRIES,
    );
    expect(tx.upsert).not.toHaveBeenCalled();
  });

  it('SHOULD write the DONE when the goal use cases pass source GOAL', async () => {
    await setup.execute({ ...base, source: 'GOAL', status: 'DONE' });

    expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ status: 'DONE' }));
  });

  it('SHOULD still accept SKIPPED on a goal task', async () => {
    await setup.execute({ ...base, status: 'SKIPPED' });

    expect(tx.upsert).toHaveBeenCalledWith(expect.objectContaining({ status: 'SKIPPED' }));
  });
});
