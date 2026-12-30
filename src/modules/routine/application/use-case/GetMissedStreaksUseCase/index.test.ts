import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  RoutineAssignmentMode,
  RoutineFrequencyKind,
  RoutineMarkStatus,
} from '@routine/domain/enum';
import * as OverdueList from '@routine/domain/service/OverdueList';
import { rotationTask, timedTask } from '@routine/domain/service/RoutineNoticeRecipients/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies, swaps } from './index.mocks';

const accessibleOwners = [{ owner: OwnerType.FAMILY, ownerId: 'family-1' }];
const memberIdsByFamily = new Map([['family-1', ['ana', 'bia', 'caio']]]);

async function run(today: string, overrides: Record<string, unknown> = {}) {
  return setup.execute({
    accessibleOwners,
    clock: { minutes: 600, today },
    memberIdsByFamily,
    ...overrides,
  });
}
// A daily task of Ana starting on the 15th: every day before today is missed once its next day arrives.
function ana() {
  return timedTask({ assigneeIds: ['ana'], startDate: '2026-12-15' });
}

describe('GetMissedStreaksUseCase', () => {
  it('SHOULD give one entry per task and member at the third miss', async () => {
    spies.findDayTasks.mockResolvedValue([ana()]);

    const entries = await run('2026-12-18');

    expect(entries).toEqual([
      {
        count: 3,
        dueDates: ['2026-12-17', '2026-12-16', '2026-12-15'],
        familyId: 'family-1',
        memberId: 'ana',
        mode: 'ASSIGNEE',
        routineId: 'routine-1',
        routineName: 'House',
        streakStartDate: '2026-12-15',
        taskId: 'task-1',
        taskName: 'Water the plants',
      },
    ]);
  });

  it('SHOULD keep the same start date on the fourth miss and the last three dates for the copy', async () => {
    spies.findDayTasks.mockResolvedValue([ana()]);

    const [entry] = await run('2026-12-19');

    expect(entry.count).toBe(4);
    expect(entry.streakStartDate).toBe('2026-12-15');
    expect(entry.dueDates).toEqual(['2026-12-18', '2026-12-17', '2026-12-16']);
  });

  it('SHOULD start a new streak after a done by anyone', async () => {
    spies.findDayTasks.mockResolvedValue([ana()]);
    spies.findMarks.mockResolvedValue([
      markFixture({ dueDate: '2026-12-16', status: RoutineMarkStatus.DONE, taskId: 'task-1' }),
    ]);

    const [entry] = await run('2026-12-21');

    expect(entry.streakStartDate).toBe('2026-12-17');
    expect(entry.count).toBe(4);
  });

  it('SHOULD drop a streak whose start is older than 53 days', async () => {
    spies.findDayTasks.mockResolvedValue([
      timedTask({ assigneeIds: ['ana'], startDate: '2026-09-01' }),
    ]);

    await expect(run('2026-12-23')).resolves.toEqual([]);
  });

  it('SHOULD name the rotation mode', async () => {
    spies.findDayTasks.mockResolvedValue([
      {
        ...rotationTask(),
        assignmentMode: RoutineAssignmentMode.ROTATION,
        startDate: '2026-12-15',
      },
    ]);

    const entries = await run('2026-12-23');

    expect(entries.every((entry) => entry.mode === 'ROTATION')).toBe(true);
  });

  it('SHOULD never alert for personal or any-member tasks nor for a member who left', async () => {
    spies.findDayTasks.mockResolvedValue([
      timedTask({ startDate: '2026-12-15' }, true),
      timedTask({ id: 'any', startDate: '2026-12-15' }),
      timedTask({ assigneeIds: ['zed'], id: 'left', startDate: '2026-12-15' }),
    ]);

    await expect(run('2026-12-23')).resolves.toEqual([]);
  });

  it('SHOULD read nothing for no family or an archived family', async () => {
    await expect(run('2026-12-23', { accessibleOwners: [] })).resolves.toEqual([]);
    await expect(
      run('2026-12-23', {
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'family-1' }],
      }),
    ).resolves.toEqual([]);
    expect(spies.findDayTasks).not.toHaveBeenCalled();
  });

  it('SHOULD use ONE read of each repository', async () => {
    spies.findDayTasks.mockResolvedValue([ana()]);

    await run('2026-12-23');

    expect(spies.findDayTasks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
  });

  it('SHOULD read the overrides of a ONCE task and not break when a family has no member list', async () => {
    spies.findDayTasks.mockResolvedValue([
      timedTask({ assigneeIds: ['ana'], frequency: { kind: RoutineFrequencyKind.ONCE } }),
    ]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-15', taskId: 'task-1', userId: 'bia' }),
    ]);

    await expect(run('2026-12-18', { memberIdsByFamily: new Map() })).resolves.toEqual([]);
    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ onceTaskIds: ['task-1'] }),
    );
  });

  it('SHOULD return nothing when the owners have only personal tasks', async () => {
    spies.findDayTasks.mockResolvedValue([timedTask({}, true)]);

    await expect(run('2026-12-23')).resolves.toEqual([]);
    expect(spies.findMarks).not.toHaveBeenCalled();
  });

  it('SHOULD ignore an alert of a task that is not in the read', async () => {
    spies.findDayTasks.mockResolvedValue([ana()]);
    const alert = { count: 3, dueDates: ['2026-12-17'], taskId: 'ghost', userId: 'ana' };
    const spy = jest.spyOn(OverdueList, 'buildTaskAlerts').mockReturnValue([alert] as never);

    await expect(run('2026-12-18')).resolves.toEqual([]);
    spy.mockRestore();
  });
});
