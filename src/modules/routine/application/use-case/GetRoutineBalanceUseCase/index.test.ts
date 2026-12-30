import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { dayTaskFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { ROUTINE_LOAD_FIXTURES } from '@routine/domain/service/RoutineLoad/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

const artifact = ROUTINE_LOAD_FIXTURES[0];
const [ME, MARINA, PEDRO] = artifact.input.memberIds;
const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: ME },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
// Listed out of order on purpose: the viewer comes first, then the names.
const members = [
  { name: 'Pedro', userId: PEDRO },
  { name: 'Marina', userId: MARINA },
  { name: 'Viewer', userId: ME },
];
const clock = { minutes: 600, today: '2026-12-23' };
const base = { accessibleOwners, clock, familyId: 'fam-1', members, userId: ME };

function dayTasks(fixture = artifact) {
  return fixture.input.tasks.map((task) => dayTaskFixture({ ...task }));
}
async function failure(work: Promise<unknown>): Promise<unknown> {
  return work.then(
    () => undefined,
    (error: { getResponse?: () => { code?: string }; status?: number }) =>
      error.getResponse?.().code ?? error.status,
  );
}

describe('GetRoutineBalanceUseCase', () => {
  beforeEach(() => {
    spies.findFamilyTasks.mockResolvedValue(dayTasks());
  });

  it('SHOULD answer the artifact week end to end with exactly two reads', async () => {
    spies.sumDoneWeights.mockResolvedValue([
      { doneById: ME, marks: 2, taskId: 'bathroom', weight: 4 },
      { doneById: MARINA, marks: 1, taskId: 'groceries', weight: 3 },
      { doneById: 'user-gone', marks: 4, taskId: 'bathroom', weight: 4 },
      { doneById: null, marks: 1, taskId: 'bathroom', weight: 4 },
    ]);

    const result = await setup.execute(base);

    expect(spies.findFamilyTasks).toHaveBeenCalledTimes(1);
    expect(spies.sumDoneWeights).toHaveBeenCalledTimes(1);
    expect(spies.sumDoneWeights).toHaveBeenCalledWith({
      familyId: 'fam-1',
      from: '2026-12-21',
      to: '2026-12-27',
    });
    expect(result.week).toEqual({ from: '2026-12-21', phase: 'CURRENT', to: '2026-12-27' });
    expect(result.members.map((item) => [item.userId, item.planned, item.done])).toEqual([
      [ME, 21, 8],
      [MARINA, 8, 3],
      [PEDRO, 5, 0],
    ]);
    expect(result.unassigned.planned).toBe(14);
    expect(result.balance).toEqual({ balanced: false, mean: 11.33, spread: 16, tolerance: 2.27 });
    expect(
      result.suggestions.map((item) => [item.taskId, item.toUserId, item.spreadAfter]),
    ).toEqual([
      ['bathroom', PEDRO, 9],
      ['vacuum', PEDRO, 10],
      ['kitchen', PEDRO, 10],
    ]);
    expect(result.members[0].taskCount).toBe(result.members[0].tasks.length);
    expect(result.readOnly).toBe(false);
  });

  it('SHOULD never return an e-mail (only the id AND the name of a member)', async () => {
    const result = await setup.execute(base);

    expect(JSON.stringify(result)).not.toContain('@');
    expect(Object.keys(result.members[0]).sort()).toEqual([
      'done',
      'name',
      'planned',
      'taskCount',
      'tasks',
      'userId',
    ]);
  });

  it('SHOULD order the members by the viewer, then the name, then the id', async () => {
    const result = await setup.execute({
      ...base,
      members: [
        { name: 'Zed', userId: 'u-3' },
        { name: 'Ana', userId: 'u-2' },
        { name: 'Ana', userId: 'u-1' },
      ],
      userId: 'someone-else',
    });

    expect(result.members.map((item) => item.userId)).toEqual(['u-1', 'u-2', 'u-3']);
  });

  it('SHOULD list a member with no tasks with zero', async () => {
    spies.findFamilyTasks.mockResolvedValue([]);

    const result = await setup.execute(base);

    expect(result.members.every((item) => item.planned === 0 && item.taskCount === 0)).toBe(true);
    expect(result.balance?.balanced).toBe(true);
    expect(result.suggestions).toEqual([]);
  });

  it('SHOULD mark an archived family read only, with a status but no suggestions', async () => {
    spies.findFamilyTasks.mockResolvedValue(dayTasks());

    const result = await setup.execute({
      ...base,
      accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
    });

    expect(result.readOnly).toBe(true);
    expect(result.suggestions).toEqual([]);
    expect(result.balance?.balanced).toBe(false);
  });

  it('SHOULD give a past week no status AND no suggestions but keep the done points', async () => {
    spies.sumDoneWeights.mockResolvedValue([{ doneById: ME, marks: 3, taskId: 'x', weight: 2 }]);

    const result = await setup.execute({ ...base, week: '2026-12-14' });

    expect(result.week.phase).toBe('PAST');
    expect(result.balance).toBeNull();
    expect(result.suggestions).toEqual([]);
    expect(result.members[0].done).toBe(6);
  });

  it('SHOULD give a future week a status AND suggestions', async () => {
    const result = await setup.execute({ ...base, week: '2026-12-28' });

    expect(result.week.phase).toBe('FUTURE');
    expect(result.balance).not.toBeNull();
  });

  it('SHOULD read "today" in the clock of the viewer (two time zones)', async () => {
    const early = await setup.execute({
      ...base,
      clock: { ...clock, today: '2026-12-27' },
      week: '2026-12-21',
    });
    const late = await setup.execute({
      ...base,
      clock: { ...clock, today: '2026-12-28' },
      week: '2026-12-21',
    });

    expect(early.week.phase).toBe('CURRENT');
    expect(late.week.phase).toBe('PAST');
  });

  it('SHOULD default to the current week AND accept the edges of the window', async () => {
    const current = await setup.execute(base);
    const before = await setup.execute({ ...base, week: '2026-06-22' });
    const after = await setup.execute({ ...base, week: '2027-06-21' });

    expect(current.week.from).toBe('2026-12-21');
    expect(before.week.from).toBe('2026-06-22');
    expect(after.week.from).toBe('2027-06-21');
  });

  it('SHOULD refuse 27 weeks away, a Tuesday AND a family the viewer does not belong to', async () => {
    expect(await failure(setup.execute({ ...base, week: '2026-06-15' }))).toBe('WEEK_OUT_OF_RANGE');
    expect(await failure(setup.execute({ ...base, week: '2027-06-28' }))).toBe('WEEK_OUT_OF_RANGE');
    expect(await failure(setup.execute({ ...base, week: '2026-12-22' }))).toBe('WEEK_NOT_MONDAY');
    expect(await failure(setup.execute({ ...base, familyId: 'fam-other' }))).toBe(403);
    expect(spies.findFamilyTasks).not.toHaveBeenCalled();
  });

  it('SHOULD read the overrides of the week ONCE AND move an accepted swap to the new owners (spec 177)', async () => {
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-21', taskId: 'bathroom', userId: MARINA }),
      overrideFixture({ dueDate: '2026-12-21', taskId: 'groceries', userId: ME }),
    ]);

    const result = await setup.execute(base);

    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledWith(
      expect.arrayContaining(['bathroom', 'groceries']),
      '2026-12-21',
      '2026-12-27',
    );
    // The internal `overridden` marker never reaches the response (its schema is strict).
    expect(JSON.stringify(result)).not.toContain('overridden');
    expect(result.members.map((item) => [item.userId, item.planned])).toEqual([
      [ME, 20],
      [MARINA, 9],
      [PEDRO, 5],
    ]);
  });
});
