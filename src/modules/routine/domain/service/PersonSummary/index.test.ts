import { ReportKind, ReportPersonKind } from '@routine/domain/enum';
import { DoneEntry, ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { summarizePeople } from './index';

const names = new Map([
  ['alex', 'Alex'],
  ['marina', 'Marina'],
  ['pedro', 'Pedro'],
]);
function entry(overrides: Partial<DoneEntry>): DoneEntry {
  return {
    date: '2026-12-21',
    doneById: 'alex',
    markDate: '2026-12-21',
    ownerUserId: 'alex',
    routineId: 'r1',
    routineOwner: OwnerType.FAMILY,
    taskId: 't1',
    weekly: false,
    weight: 2,
    ...overrides,
  };
}
function formerKeyOf(id: null | string): string {
  return id === null ? 'fm-deleted' : `fm-${id}`;
}
function run(
  units: ReportUnit[],
  entries: DoneEntry[],
  extra: Partial<Parameters<typeof summarizePeople>[0]> = {},
) {
  return summarizePeople({
    entries,
    familyInScope: true,
    formerKeyOf,
    memberIds: ['alex', 'marina', 'pedro'],
    names,
    units,
    unownedTasks: false,
    viewerId: 'pedro',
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
    ownerUserId: null,
    routineId: 'r1',
    routineOwner: OwnerType.FAMILY,
    taskId: 't1',
    ...overrides,
  };
}

describe('summarizePeople order', () => {
  it('SHOULD list the viewer first, the members by name whatever the numbers AND former members last', () => {
    const units = [
      unit({ outcome: 'MISSED', ownerUserId: 'pedro' }),
      unit({ outcome: 'DONE', ownerUserId: 'alex' }),
    ];
    const entries = [entry({ doneById: 'ghost', ownerUserId: 'ghost' })];
    const { people } = run(units, entries);

    expect(people.map((card) => card.userId ?? card.formerKey)).toEqual([
      'pedro',
      'alex',
      'marina',
      'fm-ghost',
    ]);
    expect(people[3]).toMatchObject({ kind: ReportPersonKind.FORMER_MEMBER, userId: null });
    expect(people[2]).toMatchObject({ done: 0, missed: 0, rate: null });
  });

  it('SHOULD group deleted accounts as fm-deleted AND order the former cards by key', () => {
    const entries = [
      entry({ doneById: null, ownerUserId: null }),
      entry({ doneById: 'zed', ownerUserId: 'zed' }),
      entry({ doneById: 'abe', ownerUserId: 'abe' }),
    ];
    const { people } = run([], entries);

    expect(people.slice(-3).map((card) => card.formerKey)).toEqual([
      'fm-abe',
      'fm-deleted',
      'fm-zed',
    ]);
  });
});

describe('summarizePeople covering', () => {
  it('SHOULD count Alex doing the turn of Pedro once on each side AND leave Pedro without a miss', () => {
    const units = [unit({ doneById: 'alex', outcome: 'DONE', ownerUserId: 'pedro' })];
    const entries = [entry({ doneById: 'alex', ownerUserId: 'pedro' })];
    const { people } = run(units, entries);
    const alex = people.find((card) => card.userId === 'alex');
    const pedro = people.find((card) => card.userId === 'pedro');

    expect(alex).toMatchObject({ coveredOthers: 1, done: 1, ownDone: 0 });
    expect(pedro).toMatchObject({ coveredByOthers: 1, done: 0, missed: 0, ownDone: 1, rate: 100 });
  });

  it('SHOULD give an unowned miss to nobody AND an unowned done to the doer', () => {
    const units = [
      unit({ outcome: 'MISSED' }),
      unit({ outcome: 'MISSED' }),
      unit({ doneById: 'marina', outcome: 'DONE' }),
      unit({ outcome: 'SKIPPED' }),
    ];
    const entries = [entry({ doneById: 'marina', ownerUserId: null })];
    const result = run(units, entries, { unownedTasks: true });
    const marina = result.people.find((card) => card.userId === 'marina');

    expect(result.people.map((card) => card.missed)).toEqual([0, 0, 0]);
    expect(marina).toMatchObject({ coveredOthers: 0, done: 1 });
    expect(result.unowned).toEqual({ hasTasks: true, missed: 2, skipped: 1 });
  });

  it('SHOULD keep a skipped turn out of the rate', () => {
    const units = [
      unit({ outcome: 'SKIPPED', ownerUserId: 'alex' }),
      unit({ outcome: 'DONE', ownerUserId: 'alex' }),
      unit({ outcome: 'MISSED', ownerUserId: 'alex' }),
      unit({ outcome: 'MISSED', ownerUserId: 'alex' }),
    ];
    const alex = run(units, []).people.find((card) => card.userId === 'alex');

    expect(alex).toMatchObject({ missed: 2, ownDone: 1, rate: 33, skipped: 1 });
  });
});

describe('summarizePeople load', () => {
  it('SHOULD sum the weights of the marks, leave personal tasks out AND derive the fair share', () => {
    const entries = [
      entry({ doneById: 'alex', weight: 5 }),
      entry({ doneById: 'alex', weight: 1 }),
      entry({ doneById: 'marina', weight: 3 }),
      entry({ doneById: 'pedro', routineOwner: OwnerType.USER, weight: null }),
      entry({ doneById: 'ghost', weight: 9 }),
    ];
    const result = run([], entries);

    expect(result.people.find((card) => card.userId === 'alex')?.load).toBe(6);
    expect(result.people.find((card) => card.userId === 'pedro')?.load).toBe(0);
    expect(result.fairShare).toBe(3);
  });

  it('SHOULD answer only the viewer with null fields on a personal-only scope', () => {
    const result = run(
      [unit({ outcome: 'DONE', ownerUserId: 'pedro', routineOwner: OwnerType.USER })],
      [
        entry({
          doneById: 'pedro',
          ownerUserId: 'pedro',
          routineOwner: OwnerType.USER,
          weight: null,
        }),
      ],
      { familyInScope: false, memberIds: [] },
    );

    expect(result.people).toHaveLength(1);
    expect(result.people[0]).toMatchObject({
      coveredByOthers: null,
      coveredOthers: null,
      done: 1,
      load: null,
    });
    expect(result.fairShare).toBeNull();
    expect(result.unowned).toBeNull();
  });
});

describe('summarizePeople weeks', () => {
  it('SHOULD credit the marks of a missed week to Marina AND the miss to the owner of the week', () => {
    const units = [unit({ kind: 'WEEK', outcome: 'MISSED', ownerUserId: 'alex' })];
    const entries = [
      entry({ doneById: 'marina', ownerUserId: 'alex', weekly: true }),
      entry({ doneById: 'marina', ownerUserId: 'alex', weekly: true }),
    ];
    const result = run(units, entries);

    expect(result.people.find((card) => card.userId === 'marina')?.done).toBe(2);
    expect(result.people.find((card) => card.userId === 'alex')).toMatchObject({
      missed: 1,
      rate: 0,
    });
    expect(ReportKind.WEEK).toBe('WEEK');
  });
});
