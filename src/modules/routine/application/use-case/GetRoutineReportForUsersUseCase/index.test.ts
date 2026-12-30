import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import {
  dailyFamilyTask,
  personalDaily,
  reportMark,
} from '@routine/domain/service/ReportOccurrences/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

// Monday 2026-12-28 09:00 in Sao Paulo.
const monday = new Date('2026-12-28T12:00:00.000Z');
function doneDays(taskId: string, from: string, count: number) {
  return Array.from({ length: count }, (_, index) =>
    reportMark(taskId, addDays(from, index), RoutineMarkStatus.DONE, { doneById: 'user-a' }),
  );
}
function user(userId: string, timeZone = 'America/Sao_Paulo') {
  return {
    accessibleOwners: [
      { owner: OwnerType.USER, ownerId: userId },
      { owner: OwnerType.FAMILY, ownerId: 'family-1' },
    ],
    memberIdsByFamily: new Map([['family-1', ['user-a', 'user-b']]]),
    timeZone,
    userId,
  };
}

describe('GetRoutineReportForUsersUseCase', () => {
  const family = dailyFamilyTask({ startDate: '2026-12-21' });

  beforeEach(() => {
    spies.findWeekTasks.mockResolvedValue([family]);
    spies.findReportMarks.mockResolvedValue(doneDays('task-1', '2026-12-21', 4));
  });

  it('SHOULD read each repository once for a page AND give each user the numbers of the week', async () => {
    const result = await setup.execute({ now: monday, users: [user('user-a'), user('user-b')] });

    expect(spies.findWeekTasks).toHaveBeenCalledTimes(1);
    expect(spies.findReportMarks).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(result.get('user-a')).toEqual([
      {
        done: 4,
        end: '2026-12-27',
        kind: 'WEEK',
        mine: 57,
        missed: 3,
        owner: { id: 'family-1', type: 'FAMILY' },
        rate: 57,
        start: '2026-12-21',
      },
    ]);
    expect(result.get('user-b')?.[0]).toMatchObject({ mine: null, rate: 57 });
  });

  it('SHOULD not read anything WHEN nobody is due', async () => {
    const result = await setup.execute({
      now: new Date('2026-12-29T12:00:00.000Z'),
      users: [user('user-a')],
    });

    expect(result.size).toBe(0);
    expect(spies.findWeekTasks).not.toHaveBeenCalled();
    expect(spies.findReportMarks).not.toHaveBeenCalled();
  });

  it('SHOULD compute the due date in the zone of each user', async () => {
    const sundayInSaoPaulo = new Date('2026-12-28T02:00:00.000Z');
    const result = await setup.execute({
      now: sundayInSaoPaulo,
      users: [user('user-a'), user('user-b', 'Asia/Tokyo')],
    });

    expect(result.has('user-a')).toBe(false);
    expect(result.has('user-b')).toBe(true);
  });

  it('SHOULD give a personal entry only for the own personal routine AND never leak another family', async () => {
    const mine = personalDaily({ id: 'personal-1', startDate: '2026-12-21' });
    const foreign = dailyFamilyTask({
      id: 'foreign',
      routine: { ...family.routine, id: 'routine-x', ownerId: 'family-2' },
      startDate: '2026-12-21',
    });

    spies.findWeekTasks.mockResolvedValue([family, mine, foreign]);
    spies.findReportMarks.mockResolvedValue(doneDays('personal-1', '2026-12-21', 6));

    const result = await setup.execute({ now: monday, users: [user('user-a'), user('user-b')] });

    expect(result.get('user-a')?.map((entry) => entry.owner.type)).toEqual(['USER', 'FAMILY']);
    expect(result.get('user-a')?.[0]).toMatchObject({ done: 6, mine: null });
    expect(result.get('user-b')?.map((entry) => entry.owner.id)).toEqual(['family-1']);
  });

  it('SHOULD leave out an owner without a closed unit AND an archived family', async () => {
    spies.findWeekTasks.mockResolvedValue([dailyFamilyTask({ startDate: '2026-12-28' })]);

    expect((await setup.execute({ now: monday, users: [user('user-a')] })).size).toBe(0);

    spies.findWeekTasks.mockResolvedValue([family]);
    const archived = {
      ...user('user-a'),
      accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'family-1' }],
    };

    expect((await setup.execute({ now: monday, users: [archived] })).size).toBe(0);
  });

  it('SHOULD give two entries per owner on a Monday the 1st', async () => {
    spies.findWeekTasks.mockResolvedValue([dailyFamilyTask({ startDate: '2027-01-01' })]);
    spies.findReportMarks.mockResolvedValue([]);

    const result = await setup.execute({
      now: new Date('2027-02-01T12:00:00.000Z'),
      users: [user('user-a')],
    });

    expect(result.get('user-a')?.map((entry) => `${entry.kind}:${entry.start}`)).toEqual([
      'WEEK:2027-01-25',
      'MONTH:2027-01-01',
    ]);
  });

  it('SHOULD answer nothing WHEN the owners have no task', async () => {
    spies.findWeekTasks.mockResolvedValue([]);

    expect((await setup.execute({ now: monday, users: [user('user-a')] })).size).toBe(0);
    expect(spies.findReportMarks).not.toHaveBeenCalled();
  });

  it('SHOULD skip the overrides read WHEN there is no family task AND use the rows read otherwise', async () => {
    spies.findWeekTasks.mockResolvedValue([
      personalDaily({ id: 'personal-1', startDate: '2026-12-21' }),
    ]);
    spies.findReportMarks.mockResolvedValue(doneDays('personal-1', '2026-12-21', 6));

    expect(
      (await setup.execute({ now: monday, users: [user('user-a')] })).get('user-a'),
    ).toHaveLength(1);
    expect(swaps.findOverridesBetween).not.toHaveBeenCalled();

    spies.findWeekTasks.mockResolvedValue([family]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-22', taskId: 'task-1', userId: 'user-b' }),
    ]);

    expect((await setup.execute({ now: monday, users: [user('user-a')] })).has('user-a')).toBe(
      true,
    );
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
  });

  it('SHOULD leave out a family whose routines are all archived', async () => {
    spies.findWeekTasks.mockResolvedValue([
      dailyFamilyTask({
        routine: { ...family.routine, archived: true },
        startDate: '2026-12-21',
      }),
    ]);

    expect((await setup.execute({ now: monday, users: [user('user-a')] })).size).toBe(0);
  });
});
