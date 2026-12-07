import { BadRequestException } from '@nestjs/common';

import {
  categoryFixture,
  categorySpies,
  owners,
  placeSpies,
  setup,
  visitedFixture,
} from './index.mocks';

describe('ListVisitedPlacesUseCase', () => {
  const list = [
    visitedFixture({
      id: 'a',
      name: 'Zeta',
      visit: { rating: 3, recommend: false, visitedOn: '2027-04-10' },
    }),
    visitedFixture({
      categoryId: 'cat-1',
      categoryKey: 'comida',
      countryCode: 'ES',
      destinationName: 'Madrid',
      id: 'b',
      name: 'Prado',
    }),
    visitedFixture({
      id: 'c',
      name: 'Lello',
      visit: { rating: 5, recommend: true, visitedOn: '2027-04-20' },
    }),
    visitedFixture({
      id: 'd',
      name: 'Ribeira',
      visit: { rating: 4, recommend: null, visitedOn: '2027-04-12' },
    }),
  ];

  beforeEach(() => {
    placeSpies.listVisited.mockResolvedValue(list);
    categorySpies.findByIds.mockResolvedValue([categoryFixture()]);
  });

  it('SHOULD order by country, destination, newest visit and id', async () => {
    const result = await setup.execute({ accessibleOwners: owners });

    expect(result.items.map((place) => place.id)).toEqual(['b', 'c', 'd', 'a']);
    expect(result.nextCursor).toBeNull();
    expect(placeSpies.listVisited).toHaveBeenCalledWith(owners);
    expect(categorySpies.findByIds).toHaveBeenCalledWith(['cat-1']);
  });

  it('SHOULD filter by category key, minimum rating, recommended and the name (no accents, any case)', async () => {
    async function ids(filters: object): Promise<string[]> {
      const result = await setup.execute({ accessibleOwners: owners, ...filters });

      return result.items.map((place) => place.id);
    }

    await expect(ids({ categoryKey: 'comida' })).resolves.toEqual(['b']);
    await expect(ids({ minRating: 4 })).resolves.toEqual(['b', 'c', 'd']);
    await expect(ids({ recommended: true })).resolves.toEqual(['b', 'c']);
    await expect(ids({ q: 'RIBÉIRA' })).resolves.toEqual(['d']);
  });

  it('SHOULD page by keyset: 50 items, then the cursor continues after the last one', async () => {
    placeSpies.listVisited.mockResolvedValue(
      Array.from({ length: 55 }, (_unused, index) =>
        visitedFixture({ id: `p${String(index).padStart(2, '0')}`, name: `P${index}` }),
      ),
    );

    const first = await setup.execute({ accessibleOwners: owners });

    expect(first.items).toHaveLength(50);
    expect(first.nextCursor).not.toBeNull();

    const second = await setup.execute({
      accessibleOwners: owners,
      cursor: first.nextCursor as string,
    });

    expect(second.items.map((place) => place.id)).toEqual(['p50', 'p51', 'p52', 'p53', 'p54']);
    expect(second.nextCursor).toBeNull();
  });

  it('SHOULD refuse a malformed cursor (400)', async () => {
    await expect(setup.execute({ accessibleOwners: owners, cursor: '%%%' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
