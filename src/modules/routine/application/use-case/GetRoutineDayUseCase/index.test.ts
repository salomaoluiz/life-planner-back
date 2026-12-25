import {
  overrideFixture,
  swapRequestFixture,
} from '@routine/domain/entity/mocks/routineSwap.fixture';
import { dayTaskFixture, markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RecurrenceUnit, RoutineFrequencyKind } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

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
      floatingTaskIds: [],
      from: '2026-12-14',
      onceTaskIds: [],
      taskIds: ['task-1'],
      to: '2026-12-28',
    });
    expect(day.date).toBe('2026-12-21');
    expect(day.items[0].state).toBe('DONE');
    expect(day.summary).toEqual({
      done: 1,
      due: 1,
      maintenanceOverdue: 0,
      myOverdue: 0,
      skipped: 0,
    });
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

  describe('overrides and requests (spec 177)', () => {
    const family = {
      archived: false,
      color: '#4F5BD5',
      icon: 'clock-outline',
      id: 'routine-f',
      name: 'House',
      ownerId: 'fam-1',
      ownerType: OwnerType.FAMILY,
    };
    const familyOwners = [
      { owner: OwnerType.USER, ownerId: 'user-1' },
      { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
      { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-old' },
    ];
    const now = new Date('2026-12-21T13:00:00.000Z');

    it('SHOULD read the overrides of the family tasks in the marks window AND the requests of the readable families', async () => {
      spies.findDayTasks.mockResolvedValue([
        dayTaskFixture({ ...daily, assigneeIds: ['user-1'], routine: family }),
        dayTaskFixture({ ...daily, id: 'task-p' }),
      ]);
      swaps.findOverridesBetween.mockResolvedValue([
        overrideFixture({ dueDate: '2026-12-21', taskId: 'task-1', userId: 'user-2' }),
      ]);

      const day = await setup.execute({
        accessibleOwners: familyOwners,
        clock,
        now,
        userId: 'user-1',
      });

      expect(swaps.findOverridesBetween).toHaveBeenCalledWith(
        ['task-1'],
        '2026-12-14',
        '2026-12-28',
      );
      expect(swaps.findRequestsForFamilies).toHaveBeenCalledWith({
        familyIds: ['fam-1', 'fam-old'],
        since: new Date('2026-12-20T13:00:00.000Z'),
        userId: 'user-1',
      });
      expect(day.items[0]).toMatchObject({ canRequest: false, ownerUserId: 'user-2' });
    });

    it('SHOULD NOT read requests without a viewer or without a family', async () => {
      spies.findDayTasks.mockResolvedValue([dayTaskFixture(daily)]);

      await setup.execute({ accessibleOwners: familyOwners, clock });
      await setup.execute({
        accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
        clock,
        userId: 'user-1',
      });

      expect(swaps.findRequestsForFamilies).not.toHaveBeenCalled();
    });

    it('SHOULD count the OPEN not expired requests the viewer can answer, outside archived families, not dismissed', async () => {
      spies.findDayTasks.mockResolvedValue([]);
      swaps.findRequestsForFamilies.mockResolvedValue({
        dismissed: new Map([['r-dismissed', ['user-1']]]),
        requests: [
          swapRequestFixture({ id: 'r-target', requesterId: 'user-2', targetUserId: 'user-1' }),
          swapRequestFixture({ id: 'r-open', requesterId: 'user-2', targetUserId: null }),
          swapRequestFixture({ id: 'r-dismissed', requesterId: 'user-2', targetUserId: null }),
          swapRequestFixture({
            familyId: 'fam-old',
            id: 'r-old',
            requesterId: 'user-2',
            targetUserId: 'user-1',
          }),
          swapRequestFixture({ id: 'r-mine', requesterId: 'user-1', targetUserId: 'user-2' }),
          swapRequestFixture({
            expiresAt: new Date('2026-12-21T12:00:00.000Z'),
            id: 'r-expired',
            requesterId: 'user-2',
            targetUserId: 'user-1',
          }),
        ],
      });

      const day = await setup.execute({
        accessibleOwners: familyOwners,
        clock,
        now,
        userId: 'user-1',
      });

      expect(day.incomingRequests).toBe(2);
    });

    it('SHOULD flag nobodyLeft only for the viewer open request every eligible member dismissed, loading members once per family', async () => {
      spies.findDayTasks.mockResolvedValue([]);
      swaps.findRequestsForFamilies.mockResolvedValue({
        dismissed: new Map([
          ['r-1', ['user-2', 'user-3']],
          ['r-2', ['user-2']],
        ]),
        requests: [
          swapRequestFixture({ id: 'r-1', requesterId: 'user-1', targetUserId: null }),
          swapRequestFixture({ id: 'r-2', requesterId: 'user-1', targetUserId: null }),
          swapRequestFixture({ id: 'r-3', requesterId: 'user-1', targetUserId: 'user-2' }),
        ],
      });

      const loadMemberIds = jest.fn().mockResolvedValue(['user-1', 'user-2', 'user-3']);
      const day = await setup.execute({
        accessibleOwners: familyOwners,
        clock,
        loadMemberIds,
        now,
        userId: 'user-1',
      });

      expect([...day.nobodyLeft]).toEqual(['r-1']);
      expect(loadMemberIds).toHaveBeenCalledTimes(1);
    });

    it('SHOULD NOT load the members when the viewer has no open request to the family', async () => {
      spies.findDayTasks.mockResolvedValue([]);

      const loadMemberIds = jest.fn();

      await setup.execute({
        accessibleOwners: familyOwners,
        clock,
        loadMemberIds,
        now,
        userId: 'user-1',
      });

      expect(loadMemberIds).not.toHaveBeenCalled();
    });
  });
});
