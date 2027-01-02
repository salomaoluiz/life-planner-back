import { goalDayFixture, goalFixture } from '@routine/domain/entity/mocks/routineGoal.fixture';
import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineFrequencyKind, RoutineMarkStatus, RoutineTimeKind } from '@routine/domain/enum';
import { rotationTask, timedTask } from '@routine/domain/service/RoutineNoticeRecipients/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { goals, notices, setup, spies, swaps } from './index.mocks';

const memberIdsByFamily = new Map([['family-1', ['ana', 'bia', 'caio']]]);
const range = { from: '2026-12-23', memberIdsByFamily, to: '2026-12-25' };

describe('GetDueTimedOccurrencesUseCase', () => {
  it('SHOULD give a personal task to its owner for every date of the range', async () => {
    spies.findTimedTasks.mockResolvedValue([timedTask({}, true)]);

    const { occurrences } = await setup.execute(range);

    expect(occurrences.map((item) => item.dueDate)).toEqual([
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
    ]);
    expect(occurrences[0]).toMatchObject({
      recipients: ['ana'],
      swappedFrom: null,
      time: '19:00',
      whose: 'PERSONAL',
    });
  });

  it('SHOULD follow the rotation turn on the date', async () => {
    spies.findTimedTasks.mockResolvedValue([rotationTask()]);

    const { occurrences } = await setup.execute({ ...range, from: '2026-12-21', to: '2026-12-23' });

    expect(occurrences.map((item) => item.recipients[0])).toEqual(['ana', 'bia', 'caio']);
  });

  it('SHOULD move the recipient with an override and record who it was moved from', async () => {
    spies.findTimedTasks.mockResolvedValue([timedTask({ assigneeIds: ['ana'] })]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-24', taskId: 'task-1', userId: 'bia' }),
    ]);

    const { occurrences } = await setup.execute(range);
    const moved = occurrences.find((item) => item.dueDate === '2026-12-24');

    expect(moved).toMatchObject({ ownerUserId: 'bia', recipients: ['bia'], swappedFrom: 'ana' });
    expect(occurrences.find((item) => item.dueDate === '2026-12-23')?.recipients).toEqual(['ana']);
  });

  it('SHOULD drop a former member from several assignees and give every member a task nobody owns', async () => {
    spies.findTimedTasks.mockResolvedValue([
      timedTask({ assigneeIds: ['ana', 'zed'], id: 'several' }),
      timedTask({ id: 'any' }),
    ]);

    const { occurrences } = await setup.execute({ ...range, to: '2026-12-23' });

    expect(occurrences.find((item) => item.task.id === 'several')).toMatchObject({
      recipients: ['ana'],
      whose: 'SEVERAL',
    });
    expect(occurrences.find((item) => item.task.id === 'any')).toMatchObject({
      whose: 'ANY_MEMBER',
    });
    expect(occurrences.find((item) => item.task.id === 'any')?.recipients.sort()).toEqual([
      'ana',
      'bia',
      'caio',
    ]);
  });

  it.each([RoutineMarkStatus.DONE, RoutineMarkStatus.SKIPPED])(
    'SHOULD skip a %s occurrence (an early mark of tomorrow too)',
    async (status) => {
      spies.findTimedTasks.mockResolvedValue([timedTask({}, true)]);
      spies.findMarks.mockResolvedValue([
        markFixture({ dueDate: '2026-12-23', status, taskId: 'task-1' }),
        markFixture({ dueDate: '2026-12-24', status, taskId: 'task-1' }),
      ]);

      const { occurrences } = await setup.execute(range);

      expect(occurrences.map((item) => item.dueDate)).toEqual(['2026-12-25']);
    },
  );

  it('SHOULD respect the life of the task (ended yesterday) and a ONCE task on its date only', async () => {
    spies.findTimedTasks.mockResolvedValue([
      timedTask({ endDate: '2026-12-22', id: 'ended' }, true),
      timedTask(
        { frequency: { kind: RoutineFrequencyKind.ONCE }, id: 'once', startDate: '2026-12-24' },
        true,
      ),
    ]);

    const { occurrences } = await setup.execute(range);

    expect(occurrences.map((item) => `${item.task.id}:${item.dueDate}`)).toEqual([
      'once:2026-12-24',
    ]);
    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ onceTaskIds: ['once'] }),
    );
  });

  it('SHOULD skip an archived family when the owners are known', async () => {
    spies.findTimedTasks.mockResolvedValue([timedTask()]);

    const { occurrences } = await setup.execute({
      ...range,
      owners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'family-1' }],
    });

    expect(occurrences).toEqual([]);
  });

  it('SHOULD read each repository once and return the mutes', async () => {
    spies.findTimedTasks.mockResolvedValue([timedTask(), timedTask({ id: 'task-2' }, true)]);
    notices.findMutes.mockResolvedValue(new Set(['routine-1|ana']));

    const { mutes } = await setup.execute(range);

    expect(mutes).toEqual(new Set(['routine-1|ana']));
    expect(spies.findTimedTasks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(notices.findMutes).toHaveBeenCalledTimes(1);
  });

  it('SHOULD ask a loader for the members of the families found when the families are not known upfront', async () => {
    spies.findTimedTasks.mockResolvedValue([timedTask(), timedTask({ id: 'p' }, true)]);

    const loader = jest.fn().mockResolvedValue(memberIdsByFamily);
    const { occurrences } = await setup.execute({
      ...range,
      memberIdsByFamily: loader,
      to: '2026-12-23',
    });

    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledWith(['family-1']);
    expect(occurrences.find((item) => item.task.id === 'task-1')?.recipients.sort()).toEqual([
      'ana',
      'bia',
      'caio',
    ]);
  });

  it('SHOULD stop after the first read when there is no timed task', async () => {
    await expect(setup.execute(range)).resolves.toEqual({ mutes: new Set(), occurrences: [] });
    expect(spies.findMarks).not.toHaveBeenCalled();
    expect(notices.findMutes).not.toHaveBeenCalled();
  });

  it('SHOULD skip a task without an exact time and give a family missing from the member map no recipients', async () => {
    spies.findTimedTasks.mockResolvedValue([
      timedTask({ assigneeIds: ['ana'], id: 'any-time', time: { kind: RoutineTimeKind.ANY } }),
      timedTask({ assigneeIds: ['ana'], id: 'orphan' }),
    ]);

    const { occurrences } = await setup.execute({ ...range, memberIdsByFamily: new Map() });

    expect(occurrences.every((item) => item.task.id !== 'any-time')).toBe(true);
    expect(occurrences.every((item) => item.recipients.length === 0)).toBe(true);
  });
});

describe('GetDueTimedOccurrencesUseCase goal tasks (spec 191)', () => {
  const pages = goalFixture({ amountCents: 2000, stepCents: 500, unit: 'PAGES' as never });

  it('SHOULD drop the occurrence at 20 of 20 and carry the progress of 12 of 20', async () => {
    spies.findTimedTasks.mockResolvedValue([timedTask({ goal: pages }, true)]);
    goals.findDays.mockResolvedValue(
      new Map([
        [
          'task-1|2026-12-23',
          goalDayFixture({ goalCents: 2000, totalCents: 2000, unit: 'PAGES' as never }),
        ],
        [
          'task-1|2026-12-24',
          goalDayFixture({
            dueDate: '2026-12-24',
            goalCents: 2000,
            totalCents: 1200,
            unit: 'PAGES' as never,
          }),
        ],
      ]),
    );

    const { occurrences } = await setup.execute(range);

    expect(occurrences.map((item) => item.dueDate)).toEqual(['2026-12-24', '2026-12-25']);
    expect(occurrences[0].goal).toEqual({ goal: 20, total: 12, unit: 'PAGES', unitLabel: null });
    expect(occurrences[1].goal).toMatchObject({ goal: 20, total: 0 });
  });

  it('SHOULD read the goal days of every candidate in ONE call and none without goal tasks', async () => {
    spies.findTimedTasks.mockResolvedValue([timedTask({ goal: pages }, true)]);
    goals.findDays.mockResolvedValue(new Map());

    await setup.execute(range);

    expect(goals.findDays).toHaveBeenCalledTimes(1);
    expect(goals.findDays.mock.calls[0][0]).toHaveLength(3);

    goals.findDays.mockClear();
    spies.findTimedTasks.mockResolvedValue([timedTask({}, true)]);
    await setup.execute(range);

    expect(goals.findDays).not.toHaveBeenCalled();
  });
});
