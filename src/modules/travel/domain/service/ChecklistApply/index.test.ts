import { TripChecklistGroup } from '@travel/domain/enum';

import { ChecklistLimitError, expandApply } from './index';

const G = TripChecklistGroup;
const travelers = [{ id: 't1' }, { id: 't2' }, { id: 't3' }, { id: 't4' }];
const passport = { daysBefore: 90, group: G.DOCUMENTS, perTraveler: true, title: 'Passaporte' };
const bank = { daysBefore: 7, group: G.MONEY, perTraveler: false, title: 'Avisar o banco' };

describe('expandApply', () => {
  it('SHOULD create a per-traveler item once for each traveler, in traveler order', () => {
    const { toCreate } = expandApply({
      existing: [],
      limit: 200,
      templates: [[passport]],
      travelers,
    });

    expect(toCreate.map((item) => item.travelerId)).toEqual(['t1', 't2', 't3', 't4']);
  });
  it('SHOULD skip an existing item with the same key, group and responsible', () => {
    const result = expandApply({
      existing: [{ group: G.MONEY, titleKey: 'avisar o banco', travelerId: null }],
      limit: 200,
      templates: [[bank, passport]],
      travelers,
    });

    expect(result.skipped).toBe(1);
    expect(result.toCreate).toHaveLength(4);
  });
  it('SHOULD NOT skip the same title in another group or for another responsible', () => {
    const result = expandApply({
      existing: [{ group: G.OTHER, titleKey: 'avisar o banco', travelerId: 't1' }],
      limit: 200,
      templates: [[bank]],
      travelers,
    });

    expect(result.skipped).toBe(0);
  });
  it('SHOULD skip duplicates inside the same batch and on a second apply', () => {
    const first = expandApply({ existing: [], limit: 200, templates: [[bank], [bank]], travelers });

    expect(first).toMatchObject({ skipped: 1 });
    expect(first.toCreate).toHaveLength(1);

    const again = expandApply({
      existing: first.toCreate,
      limit: 200,
      templates: [[bank]],
      travelers,
    });

    expect(again.toCreate).toHaveLength(0);
  });
  it('SHOULD give a per-traveler item on a trip with no traveler no rows', () => {
    expect(
      expandApply({ existing: [], limit: 200, templates: [[passport]], travelers: [] }).toCreate,
    ).toEqual([]);
  });
  it('SHOULD throw with the limit and the count when the batch does not fit', () => {
    const existing = Array.from({ length: 199 }, (_, index) => ({
      group: G.OTHER,
      titleKey: `item ${index}`,
      travelerId: null,
    }));

    expect(() => expandApply({ existing, limit: 200, templates: [[passport]], travelers })).toThrow(
      ChecklistLimitError,
    );
    try {
      expandApply({ existing, limit: 200, templates: [[passport]], travelers });
    } catch (error) {
      expect(error).toMatchObject({ count: 203, limit: 200 });
    }
  });
});
