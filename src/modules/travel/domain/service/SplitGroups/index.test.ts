import { TripTravelerKind } from '@travel/domain/enum';
import {
  buildGroups,
  checkGroups,
  dissolveSmallGroups,
  isSplitAvailable,
} from '@travel/domain/service/SplitGroups';

function guest(id: string, position: number, splitGroupId: null | string = null) {
  return { id, kind: TripTravelerKind.GUEST, position, splitGroupId };
}
function member(id: string, position: number) {
  return { id, kind: TripTravelerKind.MEMBER, position, splitGroupId: null };
}

describe('buildGroups', () => {
  it('puts the household first, then guest groups, then solo guests', () => {
    const groups = buildGroups(
      [
        member('m1', 0),
        member('m2', 1),
        guest('g1', 2, 'grp'),
        guest('g2', 3, 'grp'),
        guest('g3', 4),
      ],
      [{ id: 'grp', name: 'Ana e Pedro', position: 0 }],
    );

    expect(groups).toEqual([
      { key: 'HOUSEHOLD', name: null, travelerIds: ['m1', 'm2'] },
      { key: 'GROUP:grp', name: 'Ana e Pedro', travelerIds: ['g1', 'g2'] },
      { key: 'TRAVELER:g3', name: null, travelerIds: ['g3'] },
    ]);
  });

  it('keeps the household with zero people when only guests travel', () => {
    const groups = buildGroups([guest('g1', 0)], []);

    expect(groups[0]).toEqual({ key: 'HOUSEHOLD', name: null, travelerIds: [] });
    expect(groups).toHaveLength(2);
  });

  it('turns a stored group left with one guest into a solo guest', () => {
    const groups = buildGroups(
      [member('m1', 0), guest('g1', 1, 'grp')],
      [{ id: 'grp', name: 'Ana', position: 0 }],
    );

    expect(groups.map((group) => group.key)).toEqual(['HOUSEHOLD', 'TRAVELER:g1']);
  });
});

describe('isSplitAvailable', () => {
  it('needs two or more groups', () => {
    expect(isSplitAvailable(buildGroups([member('m1', 0), member('m2', 1)], []))).toBe(false);
    expect(isSplitAvailable(buildGroups([member('m1', 0), guest('g1', 1)], []))).toBe(true);
  });
});

describe('checkGroups', () => {
  const travelers = [member('m1', 0), guest('g1', 1), guest('g2', 2), guest('g3', 3)];

  it('accepts two guests joined', () => {
    expect(checkGroups([{ name: 'Ana e Pedro', travelerIds: ['g1', 'g2'] }], travelers)).toBeNull();
  });

  it.each([
    ['a member traveler', [{ name: 'x', travelerIds: ['m1', 'g1'] }]],
    ['fewer than two people', [{ name: 'x', travelerIds: ['g1'] }]],
    [
      'a traveler in two groups',
      [
        { name: 'a', travelerIds: ['g1', 'g2'] },
        { name: 'b', travelerIds: ['g2', 'g3'] },
      ],
    ],
    ['an unknown traveler', [{ name: 'x', travelerIds: ['g1', 'zz'] }]],
    ['an empty name', [{ name: '  ', travelerIds: ['g1', 'g2'] }]],
  ])('refuses %s', (_label, groups) => {
    expect(checkGroups(groups, travelers)).toBe('SPLIT_GROUP_INVALID');
  });

  it('refuses more than 20 groups', () => {
    const many = Array.from({ length: 21 }, (_, index) => ({
      name: `g${index}`,
      travelerIds: [`a${index}`, `b${index}`],
    }));
    const big = many.flatMap((group) => group.travelerIds.map((id, index) => guest(id, index)));

    expect(checkGroups(many, big)).toBe('SPLIT_GROUP_INVALID');
  });
});

describe('dissolveSmallGroups', () => {
  it('drops the removed traveler and the groups left with one person', () => {
    expect(
      dissolveSmallGroups(
        [
          { id: 'a', travelerIds: ['g1', 'g2'] },
          { id: 'b', travelerIds: ['g3', 'g4', 'g5'] },
        ],
        ['g2', 'g3'],
      ),
    ).toEqual([{ id: 'b', travelerIds: ['g4', 'g5'] }]);
  });
});
