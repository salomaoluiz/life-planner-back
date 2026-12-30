import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

const clock = { minutes: 600, today: '2026-12-23' };
const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const memberIdsByFamily = new Map([
  ['fam-1', ['user-1', 'user-2']],
  ['fam-old', ['user-1']],
]);
const base = { accessibleOwners, clock, memberIdsByFamily, userId: 'user-1' };
const daily = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-01-01',
} as const;
const family = {
  archived: false,
  color: '#4F5BD5',
  icon: 'clock-outline',
  id: 'routine-f',
  name: 'House',
  ownerId: 'fam-1',
  ownerType: OwnerType.FAMILY,
};

async function codeOf(work: Promise<unknown>): Promise<unknown> {
  try {
    await work;
  } catch (error) {
    return (error as { getResponse?: () => { code?: string } }).getResponse?.().code ?? error;
  }

  return undefined;
}

describe('GetRoutineWeekUseCase', () => {
  it('SHOULD answer WEEK_NOT_MONDAY for a Tuesday', async () => {
    expect(await codeOf(setup.execute({ ...base, week: '2026-12-22' }))).toBe('WEEK_NOT_MONDAY');
  });

  it('SHOULD answer WEEK_OUT_OF_RANGE at +27 and -27 weeks AND accept +-26', async () => {
    expect(await codeOf(setup.execute({ ...base, week: '2027-06-28' }))).toBe('WEEK_OUT_OF_RANGE');
    expect(await codeOf(setup.execute({ ...base, week: '2026-06-15' }))).toBe('WEEK_OUT_OF_RANGE');
    expect(await codeOf(setup.execute({ ...base, week: '2027-06-21' }))).toBeUndefined();
    expect(await codeOf(setup.execute({ ...base, week: '2026-06-22' }))).toBeUndefined();
  });

  it('SHOULD refuse an ownerId outside the accessible owners', async () => {
    await expect(setup.execute({ ...base, ownerId: 'fam-other' })).rejects.toMatchObject({
      status: 403,
    });
  });

  it('SHOULD default to the current Monday of the clock AND list the 7 days', async () => {
    const result = await setup.execute(base);

    expect(result.week).toBe('2026-12-21');
    expect(result.today).toBe('2026-12-23');
    expect(result.days).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
  });

  it('SHOULD treat the user id as personal only: no family reads, showUnassigned false', async () => {
    spies.findWeekTasks.mockResolvedValue([dayTaskFixture({ ...daily, id: 'task-p' })]);

    const result = await setup.execute({ ...base, ownerId: 'user-1' });

    expect(spies.findWeekTasks).toHaveBeenCalledWith([{ owner: 'USER', ownerId: 'user-1' }]);
    expect(swaps.findOverridesBetween).not.toHaveBeenCalled();
    expect(swaps.findRequestsForFamilies).not.toHaveBeenCalled();
    expect(result.showUnassigned).toBe(false);
    expect(result.people).toHaveLength(1);
  });

  it('SHOULD read tasks, marks, overrides and requests once each for one family', async () => {
    spies.findWeekTasks.mockResolvedValue([
      dayTaskFixture({ ...daily, assigneeIds: ['user-2'], id: 'task-f', routine: family }),
    ]);
    spies.findMarks.mockResolvedValue([markFixture({ dueDate: '2026-12-22', taskId: 'task-f' })]);
    swaps.findRequestsForFamilies.mockResolvedValue({ dismissed: new Map(), requests: [] });

    const result = await setup.execute({ ...base, ownerId: 'fam-1' });

    expect(spies.findWeekTasks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledWith({
      from: '2026-12-21',
      onceTaskIds: [],
      taskIds: ['task-f'],
      to: '2026-12-27',
    });
    expect(swaps.findOverridesBetween).toHaveBeenCalledWith(['task-f'], '2026-12-21', '2026-12-27');
    expect(swaps.findRequestsForFamilies).toHaveBeenCalledTimes(1);
    expect(result.showUnassigned).toBe(true);
    expect(result.items[0].rowUserId).toBe('user-2');
    expect(result.people.map((person) => person.userId)).toEqual(['user-1', 'user-2']);
  });

  it('SHOULD skip the override and request reads for a personal-only user', async () => {
    spies.findWeekTasks.mockResolvedValue([dayTaskFixture({ ...daily, id: 'task-p' })]);

    await setup.execute({
      ...base,
      accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
    });

    expect(swaps.findOverridesBetween).not.toHaveBeenCalled();
    expect(swaps.findRequestsForFamilies).not.toHaveBeenCalled();
  });

  it('SHOULD hold every referenced routine AND mark an archived family read-only', async () => {
    spies.findWeekTasks.mockResolvedValue([
      dayTaskFixture({ ...daily, id: 'task-p' }),
      dayTaskFixture({
        ...daily,
        id: 'task-o',
        routine: { ...family, id: 'routine-o', ownerId: 'fam-old' },
      }),
    ]);
    swaps.findRequestsForFamilies.mockResolvedValue({ dismissed: new Map(), requests: [] });

    const result = await setup.execute(base);

    expect(result.routines.get('routine-1')).toMatchObject({ readOnly: false });
    expect(result.routines.get('routine-o')).toMatchObject({ readOnly: true });
  });
});
