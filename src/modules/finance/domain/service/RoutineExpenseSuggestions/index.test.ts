import { rank } from './index';

const linked = [
  { categoryId: 'pet', descriptionKey: 'vet' },
  { categoryId: 'pet', descriptionKey: 'food' },
];

function candidate(
  groupId: string,
  categoryId: string,
  descriptionKey: string,
  date = '2026-12-01',
) {
  return { categoryId, date, descriptionKey, groupId };
}

describe('rank', () => {
  it('SHOULD return nothing without linked rows', () => {
    expect(rank({ candidates: [candidate('a', 'pet', 'vet')], linked: [] })).toEqual([]);
  });

  it('SHOULD match by category or by key and drop the rest', () => {
    expect(
      rank({
        candidates: [
          candidate('cat', 'pet', 'x'),
          candidate('key', 'other', 'vet'),
          candidate('none', 'other', 'y'),
        ],
        linked,
      }),
    ).toEqual(['cat', 'key']);
  });

  it('SHOULD add the category count and the key count', () => {
    expect(
      rank({
        candidates: [
          candidate('cat', 'pet', 'x', '2026-12-09'),
          candidate('both', 'pet', 'vet', '2026-12-01'),
        ],
        linked,
      }),
    ).toEqual(['both', 'cat']);
  });

  it('SHOULD break ties by date descending then group id', () => {
    expect(
      rank({
        candidates: [
          candidate('b', 'pet', 'x', '2026-12-02'),
          candidate('a', 'pet', 'x', '2026-12-02'),
          candidate('c', 'pet', 'x', '2026-12-05'),
        ],
        linked,
      }),
    ).toEqual(['c', 'a', 'b']);
  });

  it('SHOULD cap the result at 10 by default and honor a limit', () => {
    const many = Array.from({ length: 14 }, (_, index) =>
      candidate(`g${String(index).padStart(2, '0')}`, 'pet', 'x'),
    );

    expect(rank({ candidates: many, linked })).toHaveLength(10);
    expect(rank({ candidates: many, limit: 3, linked })).toHaveLength(3);
  });
});
