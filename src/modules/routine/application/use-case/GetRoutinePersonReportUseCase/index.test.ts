import { NotFoundException } from '@nestjs/common';

import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import { ReportFilter, ReportKind, RoutineMarkStatus } from '@routine/domain/enum';
import { dailyFamilyTask, REPORT_CLOCK } from '@routine/domain/service/ReportOccurrences/fixtures';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetRoutineReportUseCase } from '../GetRoutineReportUseCase';
import { setup, spies } from './index.mocks';

const base = {
  accessibleOwners: [
    { owner: OwnerType.USER, ownerId: 'user-a' },
    { owner: OwnerType.FAMILY, ownerId: 'family-1' },
  ],
  clock: REPORT_CLOCK,
  kind: ReportKind.WEEK,
  memberIdsByFamily: new Map([['family-1', ['user-a', 'user-b']]]),
  names: new Map([
    ['user-a', 'Alex'],
    ['user-b', 'Bia'],
  ]),
  ownerId: 'ALL',
  timeZone: 'America/Sao_Paulo',
  userId: 'user-a',
};
function mark(dueDate: string, doneById: string, status = RoutineMarkStatus.DONE) {
  return markFixture({
    doneById,
    doneOn: dueDate,
    dueDate,
    status,
    taskId: 'task-1',
    turnUserId: null,
  });
}

describe('GetRoutinePersonReportUseCase', () => {
  const task = dailyFamilyTask({ startDate: '2026-12-21' });

  beforeEach(() => {
    spies.findWeekTasks.mockResolvedValue([task]);
    // Alex owns the task: done on the 21st by Bia (covered), skipped on the 22nd, the 23rd missed.
    spies.findMarks.mockResolvedValue([
      mark('2026-12-21', 'user-b'),
      mark('2026-12-22', 'user-a', RoutineMarkStatus.SKIPPED),
    ]);
  });

  it('SHOULD list the items of Alex with the counts of the whole list', async () => {
    const data = await setup.execute({ ...base, userKey: 'user-a' });

    expect(data.items.map((item) => `${item.dueDate}:${item.state}:${item.relation}`)).toEqual([
      '2026-12-23:MISSED:OWN',
      '2026-12-22:SKIPPED:OWN',
      '2026-12-21:DONE:BY_OTHER_ON_TURN',
    ]);
    expect(data.counts).toEqual({ all: 3, covered: 1, missed: 1, skipped: 1 });
    expect(data.person).toMatchObject({ coveredByOthers: 1, kind: 'VIEWER', name: 'Alex' });
    expect(spies.findMarks).toHaveBeenCalledTimes(1);
    expect(spies.findReportMarks).not.toHaveBeenCalled();
  });

  it('SHOULD filter MISSED while the counts stay AND carry the names of the ids used', async () => {
    const data = await setup.execute({ ...base, filter: ReportFilter.MISSED, userKey: 'user-a' });

    expect(data.items).toHaveLength(1);
    expect(data.counts.all).toBe(3);
    expect(data.people.get('user-b')).toEqual({ kind: 'MEMBER', name: 'Bia' });
  });

  it('SHOULD answer the same numbers as the report card of the same person', async () => {
    const report = new GetRoutineReportUseCase(
      spies as never,
      { findOverridesBetween: jest.fn().mockResolvedValue([]) } as never,
    );

    spies.findReportMarks.mockResolvedValue([
      {
        doneById: 'user-b',
        doneOn: '2026-12-21',
        dueDate: '2026-12-21',
        status: 'DONE',
        taskId: 'task-1',
        turnUserId: null,
        weight: null,
      },
      {
        doneById: 'user-a',
        doneOn: '2026-12-22',
        dueDate: '2026-12-22',
        status: 'SKIPPED',
        taskId: 'task-1',
        turnUserId: null,
        weight: null,
      },
    ]);

    const [data, card] = await Promise.all([
      setup.execute({ ...base, userKey: 'user-a' }),
      report
        .execute(base)
        .then((result) => result.people.find((person) => person.userId === 'user-a')),
    ]);

    expect(data.person).toMatchObject({
      done: card?.done,
      missed: card?.missed,
      ownDone: card?.ownDone,
      rate: card?.rate,
      skipped: card?.skipped,
    });
  });

  it('SHOULD answer 404 for an unknown key, a raw former id AND a member outside a personal scope', async () => {
    await expect(setup.execute({ ...base, userKey: 'nobody' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      setup.execute({ ...base, ownerId: 'PERSONAL', userKey: 'user-b' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('SHOULD resolve a former member by key AND return their ids as null', async () => {
    spies.findMarks.mockResolvedValue([mark('2026-12-21', 'ghost')]);

    const { formerKeyOf } = await import('@routine/application/service/ReportScope');
    const data = await setup.execute({ ...base, userKey: formerKeyOf('ghost') });

    expect(data.person).toMatchObject({ kind: 'FORMER_MEMBER', name: null, userId: null });
    expect(data.items[0]).toMatchObject({ doneById: null, relation: 'IN_PLACE_OF' });
  });

  it('SHOULD answer null names WHEN the family has no member list AND no name is known', async () => {
    const data = await setup.execute({
      ...base,
      memberIdsByFamily: new Map(),
      names: new Map(),
      userKey: 'user-a',
    });

    expect(data.person.name).toBeNull();
    expect(data.people.get('user-a')).toEqual({ kind: 'VIEWER', name: null });
  });
});
