import { markFixture } from '@routine/domain/entity/mocks/routineTaskMark.fixture';
import {
  ReportFilter,
  ReportRelation,
  RoutineMarkStatus,
  RoutineSkipReasonKey,
} from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import { DoneEntry, ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { filterItems, personItems } from './index';

function formerKeyOf(id: null | string): string {
  return id === null ? 'fm-deleted' : `fm-${id}`;
}
const taskRefs = new Map([
  [
    't1',
    {
      name: 'Trash',
      routineColor: '#111111',
      routineIcon: 'a',
      routineId: 'r1',
      routineName: 'House',
    },
  ],
  [
    't2',
    {
      name: 'Bathroom',
      routineColor: '#111111',
      routineIcon: 'a',
      routineId: 'r1',
      routineName: 'House',
    },
  ],
]);

function run(units: ReportUnit[], extra: Partial<Parameters<typeof personItems>[0]> = {}) {
  return personItems({
    entries: [],
    formerKeyOf,
    marks: [],
    person: { userId: 'marina' },
    taskRefs,
    units,
    ...extra,
  });
}
function unit(overrides: Partial<ReportUnit>): ReportUnit {
  return {
    ahead: false,
    date: '2026-12-21',
    daysEarly: null,
    doneById: null,
    kind: 'OCCURRENCE',
    outcome: 'MISSED',
    ownerUserId: 'marina',
    routineId: 'r1',
    routineOwner: OwnerType.FAMILY,
    taskId: 't1',
    ...overrides,
  };
}

describe('personItems relations', () => {
  it('SHOULD give OWN, BY_OTHER_ON_TURN, IN_PLACE_OF AND UNOWNED to Marina', () => {
    const units = [
      unit({ date: '2026-12-21', doneById: 'marina', outcome: 'DONE' }),
      unit({ date: '2026-12-22', doneById: 'alex', outcome: 'DONE' }),
      unit({ date: '2026-12-23', doneById: 'marina', outcome: 'DONE', ownerUserId: 'pedro' }),
      unit({ date: '2026-12-24', doneById: 'marina', outcome: 'DONE', ownerUserId: null }),
      unit({ date: '2026-12-25', outcome: 'SKIPPED' }),
      unit({ date: '2026-12-26', outcome: 'MISSED' }),
    ];
    const { counts, items } = run(units);

    expect(items.map((item) => `${item.dueDate}:${item.state}:${item.relation}`)).toEqual([
      '2026-12-26:MISSED:OWN',
      '2026-12-25:SKIPPED:OWN',
      '2026-12-24:DONE:UNOWNED',
      '2026-12-23:DONE:IN_PLACE_OF',
      '2026-12-22:DONE:BY_OTHER_ON_TURN',
      '2026-12-21:DONE:OWN',
    ]);
    expect(counts).toEqual({ all: 6, covered: 2, missed: 1, skipped: 1 });
  });

  it('SHOULD never list the miss or skip of another person AND of nobody', () => {
    const units = [
      unit({ outcome: 'MISSED', ownerUserId: 'pedro' }),
      unit({ outcome: 'SKIPPED', ownerUserId: 'pedro' }),
      unit({ outcome: 'MISSED', ownerUserId: null }),
    ];

    expect(run(units).items).toEqual([]);
  });

  it('SHOULD sort newest first then by task name AND show the days early only on a done ahead', () => {
    const units = [
      unit({ date: '2026-12-21', doneById: 'marina', outcome: 'DONE', taskId: 't1' }),
      unit({
        ahead: true,
        date: '2026-12-21',
        daysEarly: 2,
        doneById: 'marina',
        outcome: 'DONE',
        taskId: 't2',
      }),
    ];
    const { items } = run(units);

    expect(items.map((item) => `${item.taskName}:${item.daysEarly}`)).toEqual([
      'Bathroom:2',
      'Trash:null',
    ]);
  });

  it('SHOULD carry the skip reason only on a skipped item', () => {
    const marks = [
      markFixture({
        dueDate: '2026-12-21',
        skipReason: 'Travelling',
        skipReasonKey: RoutineSkipReasonKey.TRAVELING,
        status: RoutineMarkStatus.SKIPPED,
        taskId: 't1',
      }),
    ];
    const [item] = run([unit({ outcome: 'SKIPPED' })], { marks }).items;

    expect(item).toMatchObject({
      skipReason: 'Travelling',
      skipReasonKey: RoutineSkipReasonKey.TRAVELING,
    });
    expect(run([unit({ outcome: 'MISSED' })], { marks }).items[0]).toMatchObject({
      skipReason: null,
      skipReasonKey: null,
    });
  });

  it('SHOULD list the misses of a week for its owner AND the weekly marks Marina did', () => {
    const units = [unit({ date: '2026-12-20', kind: 'WEEK', outcome: 'MISSED' })];
    const entries: DoneEntry[] = [
      {
        date: '2026-12-20',
        doneById: 'marina',
        markDate: '2026-12-16',
        ownerUserId: 'pedro',
        routineId: 'r1',
        routineOwner: OwnerType.FAMILY,
        taskId: 't1',
        weekly: true,
        weight: 2,
      },
    ];
    const { items } = run(units, { entries });

    expect(items.map((item) => `${item.dueDate}:${item.state}:${item.relation}`)).toEqual([
      '2026-12-20:MISSED:OWN',
      '2026-12-16:DONE:IN_PLACE_OF',
    ]);
  });
});

describe('personItems filter, cap AND former members', () => {
  it('SHOULD filter while the counts stay on the full list', () => {
    const units = [unit({ outcome: 'MISSED' }), unit({ date: '2026-12-22', outcome: 'SKIPPED' })];
    const { counts, items } = run(units, { filter: ReportFilter.MISSED });

    expect(items).toHaveLength(1);
    expect(counts.all).toBe(2);
    expect(filterItems(run(units).items, ReportFilter.COVERED)).toEqual([]);
  });

  it('SHOULD cap at 500 rows AND keep counts.all at 501', () => {
    const units = Array.from({ length: 501 }, (_, index) =>
      unit({ date: addDays('2025-12-01', index), outcome: 'MISSED' }),
    );
    const result = run(units);

    expect(result.items).toHaveLength(500);
    expect(result.truncated).toBe(true);
    expect(result.counts.all).toBe(501);
  });

  it('SHOULD resolve a former card by its key AND the deleted account by fm-deleted', () => {
    const units = [
      unit({ doneById: 'ghost', outcome: 'DONE', ownerUserId: 'ghost' }),
      unit({ date: '2026-12-22', doneById: null, outcome: 'DONE', ownerUserId: 'pedro' }),
    ];

    expect(run(units, { person: { formerKey: 'fm-ghost', userId: null } }).items).toHaveLength(1);
    expect(
      run(units, { person: { formerKey: 'fm-deleted', userId: null } }).items[0],
    ).toMatchObject({
      dueDate: '2026-12-22',
      relation: ReportRelation.IN_PLACE_OF,
    });
  });

  it('SHOULD filter SKIPPED AND leave out a unit of a task without a reference', () => {
    const units = [
      unit({ outcome: 'MISSED' }),
      unit({ date: '2026-12-22', outcome: 'SKIPPED' }),
      unit({ date: '2026-12-23', outcome: 'MISSED', taskId: 'unknown' }),
    ];
    const { counts, items } = run(units, { filter: ReportFilter.SKIPPED });

    expect(items.map((item) => item.dueDate)).toEqual(['2026-12-22']);
    expect(counts.all).toBe(2);
  });

  it('SHOULD sort the same task name by the task id', () => {
    const twins = new Map(taskRefs).set('t0', { ...taskRefs.get('t1')!, routineId: 'r1' });
    const units = [unit({ taskId: 't1' }), unit({ taskId: 't0' })];

    expect(run(units, { taskRefs: twins }).items.map((item) => item.taskId)).toEqual(['t0', 't1']);
  });

  it('SHOULD read the days early of a weekly mark done before its date AND ignore a week of another person', () => {
    const entry: DoneEntry = {
      date: '2026-12-20',
      doneById: 'marina',
      markDate: '2026-12-16',
      ownerUserId: 'marina',
      routineId: 'r1',
      routineOwner: OwnerType.FAMILY,
      taskId: 't1',
      weekly: true,
      weight: 2,
    };
    const marks = [
      markFixture({
        doneOn: '2026-12-14',
        dueDate: '2026-12-16',
        status: RoutineMarkStatus.DONE,
        taskId: 't1',
      }),
    ];
    const units = [
      unit({ date: '2026-12-20', kind: 'WEEK', outcome: 'MISSED', ownerUserId: 'pedro' }),
      unit({ date: '2026-12-27', kind: 'WEEK', outcome: 'DONE' }),
    ];
    const { items } = run(units, { entries: [entry, { ...entry, weekly: false }], marks });

    expect(items.map((item) => `${item.dueDate}:${item.daysEarly}`)).toEqual(['2026-12-16:2']);
  });
});
