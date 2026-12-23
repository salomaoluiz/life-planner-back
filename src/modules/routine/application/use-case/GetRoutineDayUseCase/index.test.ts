import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const clock = { minutes: 600, today: '2026-12-21' };
const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
];
const daily: Pick<RoutineTaskEntity, 'frequency' | 'startDate'> = {
  frequency: { interval: 1, kind: RoutineFrequencyKind.INTERVAL, unit: RecurrenceUnit.DAY },
  startDate: '2026-01-01',
};

describe('GetRoutineDayUseCase', () => {
  it('SHOULD read exactly the tasks AND the marks, then build the day', async () => {
    spies.findDayTasks.mockResolvedValue([dayTaskFixture(daily)]);
    spies.findMarks.mockResolvedValue([markFixture()]);

    const day = await setup.execute({ accessibleOwners, clock });

    expect(spies.findDayTasks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledWith({
      from: '2026-12-14',
      onceTaskIds: [],
      taskIds: ['task-1'],
      to: '2026-12-28',
    });
    expect(day.date).toBe('2026-12-21');
    expect(day.items[0].state).toBe('DONE');
    expect(day.summary).toEqual({ done: 1, due: 1, skipped: 0 });
    expect(day.routines.get('routine-1')).toMatchObject({ name: 'House', readOnly: false });
  });

  it('SHOULD widen the marks window around a future day AND pass the ONCE task ids', async () => {
    spies.findDayTasks.mockResolvedValue([
      dayTaskFixture({ frequency: { kind: RoutineFrequencyKind.ONCE }, id: 'once-1' }),
    ]);

    await setup.execute({ accessibleOwners, clock, date: '2026-12-28' });

    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-12-14', onceTaskIds: ['once-1'], to: '2027-01-04' }),
    );
  });

  it('SHOULD narrow the owners with ownerId AND answer 403 for an unreadable one', async () => {
    await setup.execute({ accessibleOwners, clock, ownerId: 'user-1' });

    expect(spies.findDayTasks).toHaveBeenCalledWith([{ owner: OwnerType.USER, ownerId: 'user-1' }]);
    await expect(
      setup.execute({ accessibleOwners, clock, ownerId: 'other' }),
    ).rejects.toMatchObject({
      status: 403,
    });
  });

  it('SHOULD accept today -7 and +7 AND refuse +8 and -8 with DATE_OUT_OF_RANGE', async () => {
    await expect(
      setup.execute({ accessibleOwners, clock, date: '2026-12-14' }),
    ).resolves.toBeDefined();
    await expect(
      setup.execute({ accessibleOwners, clock, date: '2026-12-28' }),
    ).resolves.toBeDefined();
    await expect(
      setup.execute({ accessibleOwners, clock, date: '2026-12-29' }),
    ).rejects.toMatchObject({
      status: 422,
    });
    await expect(
      setup.execute({ accessibleOwners, clock, date: '2026-12-13' }),
    ).rejects.toMatchObject({
      status: 422,
    });
  });

  it('SHOULD leave previous and upcoming empty on another day AND flag an archived family read only', async () => {
    spies.findDayTasks.mockResolvedValue([
      dayTaskFixture({
        ...daily,
        routine: {
          archived: false,
          color: '#4F5BD5',
          icon: 'clock-outline',
          id: 'routine-f',
          name: 'Old',
          ownerId: 'fam-old',
          ownerType: OwnerType.FAMILY,
        },
      }),
    ]);

    const day = await setup.execute({ accessibleOwners, clock, date: '2026-12-22' });

    expect(day.previous).toEqual([]);
    expect(day.upcoming).toEqual([]);
    expect(day.routines.get('routine-f')?.readOnly).toBe(true);
  });
});
