import { overrideFixture } from '@routine/domain/entity/mocks/routineSwap.fixture';
import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { RoutineFrequencyKind } from '@routine/domain/enum';
import { exactTask, familyRoutine } from '@routine/domain/service/RoutineDayLines/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { notices, setup, spies, swaps } from './index.mocks';

// 02:00 UTC of the 24th: still the 23rd in São Paulo, already the 24th in Lisbon... and the 24th 11:00 in Tokyo.
const now = new Date('2026-12-24T02:00:00.000Z');
function personalOf(id: string, ownerId: string) {
  return {
    ...exactTask(id, '08:00', { startDate: '2026-12-20' }),
    routine: { ...familyRoutine(`r-${ownerId}`), ownerId, ownerType: OwnerType.USER },
  };
}
function user(userId: string, timeZone: string) {
  return {
    accessibleOwners: [
      { owner: OwnerType.USER, ownerId: userId },
      { owner: OwnerType.FAMILY, ownerId: 'family-1' },
    ],
    memberIdsByFamily: new Map([['family-1', ['ana', 'bia']]]),
    timeZone,
    userId,
  };
}

describe('GetRoutineDaySummaryForUsersUseCase', () => {
  it('SHOULD read each repository once for a page and build the lines per user', async () => {
    spies.findDayTasks.mockResolvedValue([
      personalOf('ana-task', 'ana'),
      personalOf('bia-task', 'bia'),
      { ...exactTask('shared', '09:00'), routine: familyRoutine() },
    ]);

    const result = await setup.execute({
      now,
      users: [user('ana', 'America/Sao_Paulo'), user('bia', 'America/Sao_Paulo')],
    });

    expect(
      result
        .get('ana')
        ?.today?.names.map((name) => name.name)
        .sort(),
    ).toEqual(['ana-task', 'shared']);
    expect(
      result
        .get('bia')
        ?.today?.names.map((name) => name.name)
        .sort(),
    ).toEqual(['bia-task', 'shared']);
    expect(spies.findDayTasks).toHaveBeenCalledTimes(1);
    expect(spies.findMarks).toHaveBeenCalledTimes(1);
    expect(swaps.findOverridesBetween).toHaveBeenCalledTimes(1);
    expect(notices.findMutes).toHaveBeenCalledTimes(1);
  });

  it('SHOULD give each user the date of their own time zone', async () => {
    spies.findDayTasks.mockResolvedValue([
      personalOf('ana-task', 'ana'),
      personalOf('bia-task', 'bia'),
    ]);
    // Ana (Sao Paulo, the 23rd) marked her 23rd occurrence; Bia (Tokyo, the 24th) has not marked the 24th.
    spies.findMarks.mockResolvedValue([markFixture({ dueDate: '2026-12-23', taskId: 'ana-task' })]);

    const result = await setup.execute({
      now,
      users: [user('ana', 'America/Sao_Paulo'), user('bia', 'Asia/Tokyo')],
    });

    expect(result.get('ana')?.today).toBeNull();
    expect(result.get('bia')?.today?.count).toBe(1);
  });

  it('SHOULD leave out a routine the user muted and keep it for the others', async () => {
    spies.findDayTasks.mockResolvedValue([
      { ...exactTask('shared', '09:00'), routine: familyRoutine() },
    ]);
    notices.findMutes.mockResolvedValue(new Set(['routine-f|ana']));

    const result = await setup.execute({
      now,
      users: [user('ana', 'America/Sao_Paulo'), user('bia', 'America/Sao_Paulo')],
    });

    expect(result.get('ana')?.today).toBeNull();
    expect(result.get('bia')?.today?.count).toBe(1);
  });

  it('SHOULD read nothing for no users and stop after the tasks when there are none', async () => {
    await expect(setup.execute({ now, users: [] })).resolves.toEqual(new Map());
    await expect(setup.execute({ now, users: [user('ana', 'UTC')] })).resolves.toEqual(new Map());
    expect(spies.findMarks).not.toHaveBeenCalled();
  });

  it('SHOULD pass the ONCE task ids to the marks and apply a turn override of a family task', async () => {
    spies.findDayTasks.mockResolvedValue([
      {
        ...exactTask('once-task', '09:00', {
          frequency: { kind: RoutineFrequencyKind.ONCE },
          startDate: '2026-12-23',
        }),
        routine: familyRoutine(),
      },
    ]);
    swaps.findOverridesBetween.mockResolvedValue([
      overrideFixture({ dueDate: '2026-12-23', taskId: 'once-task', userId: 'bia' }),
    ]);

    await setup.execute({ now, users: [user('ana', 'America/Sao_Paulo')] });

    expect(spies.findMarks).toHaveBeenCalledWith(
      expect.objectContaining({ onceTaskIds: ['once-task'] }),
    );
    expect(swaps.findOverridesBetween).toHaveBeenCalledWith(
      ['once-task'],
      expect.any(String),
      expect.any(String),
    );
  });
});
