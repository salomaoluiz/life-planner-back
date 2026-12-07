import { ForbiddenException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { categoryFixture, categorySpies, owners, setup } from './index.mocks';

const base = { accessibleOwners: owners, ownerId: 'user-1', ownerType: OwnerType.USER };
function withCount(over = {}) {
  return { ...categoryFixture(over), placeCount: 2 };
}

describe('ListPlaceCategoriesUseCase', () => {
  it('SHOULD list the categories AND the suggestions not used yet (key or same active name)', async () => {
    categorySpies.listWithCounts.mockResolvedValue([
      withCount({ id: 'a', suggestionKey: 'FOOD' }),
      withCount({
        archived: true,
        id: 'b',
        name: 'Beach',
        nameKey: 'beach',
        suggestionKey: 'BEACH',
      }),
      withCount({ id: 'c', name: 'Nature', nameKey: 'nature' }),
      withCount({ archived: true, id: 'd', name: 'Tour', nameKey: 'tour' }),
    ]);

    const result = await setup.execute(base);

    expect(result.items).toHaveLength(4);
    expect(result.suggestions.map((item) => item.key)).toEqual([
      'ATTRACTION',
      'SHOPPING',
      'TOUR',
      'NIGHTLIFE',
    ]);
    expect(result.suggestions[0]).toMatchObject({
      color: expect.any(String),
      name: 'Attraction/Museum',
    });
    expect(result.readOnly).toBe(false);
  });

  it('SHOULD name the suggestions in pt-BR AND treat the same name in that language as used', async () => {
    categorySpies.listWithCounts.mockResolvedValue([
      withCount({ name: 'Comida', nameKey: 'comida' }),
    ]);

    const result = await setup.execute({ ...base, language: 'pt-BR' });

    expect(result.suggestions.map((item) => item.key)).not.toContain('FOOD');
    expect(result.suggestions.find((item) => item.key === 'BEACH')?.name).toBe('Praia');
  });

  it('SHOULD refuse an owner the caller does not read (403) AND mark an archived family read only', async () => {
    await expect(setup.execute({ ...base, ownerId: 'other' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    categorySpies.listWithCounts.mockResolvedValue([]);
    const result = await setup.execute({
      accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      ownerId: 'fam-1',
      ownerType: OwnerType.FAMILY,
    });

    expect(result.readOnly).toBe(true);
  });
});
