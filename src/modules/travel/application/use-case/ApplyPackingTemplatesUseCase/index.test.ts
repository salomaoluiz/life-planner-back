import { NotFoundException } from '@nestjs/common';

import {
  archivedOwners,
  owners,
  packingItemFixture,
  packingSpies,
  packingTemplateFixture,
  setup,
  templateSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  locale: 'pt-BR' as const,
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('ApplyPackingTemplatesUseCase', () => {
  beforeEach(() => {
    packingSpies.listByTrip.mockResolvedValue([]);
    packingSpies.createMany.mockImplementation(async (_t: string, items: unknown[]) =>
      items.map((_, index) => packingItemFixture({ id: `p-${index}` })),
    );
  });

  it('SHOULD apply the BASIC preset for a traveler in one insert', async () => {
    const result = await setup.execute({
      ...base,
      templates: [{ preset: 'BASIC' }],
      travelerId: 'tr-1',
    });

    expect(result.created).toBe(48);
    expect(result.skipped).toBe(0);
    expect(packingSpies.createMany).toHaveBeenCalledTimes(1);
    expect(packingSpies.createMany.mock.calls[0][1][0]).toMatchObject({
      name: 'Calcinhas',
      quantity: 15,
      quantityMode: 'FIXED',
      travelerId: 'tr-1',
    });
  });
  it('SHOULD expand own perTraveler items AND skip repeated ones', async () => {
    templateSpies.findById.mockResolvedValue(packingTemplateFixture());
    packingSpies.listByTrip.mockResolvedValue([
      packingItemFixture({
        category: 'Clothes',
        categoryKey: 'clothes',
        nameKey: 'socks',
        travelerId: 'tr-1',
      }),
    ]);

    const result = await setup.execute({ ...base, templates: [{ templateId: 'ptpl-1' }] });

    expect(result).toMatchObject({ created: 1, skipped: 1 });
    expect(packingSpies.createMany.mock.calls[0][1][0].travelerId).toBe('tr-2');
  });
  it('SHOULD write nothing when the created items would pass 300', async () => {
    packingSpies.listByTrip.mockResolvedValue(
      Array.from({ length: 299 }, (_, index) =>
        packingItemFixture({ id: `e-${index}`, nameKey: `e${index}` }),
      ),
    );

    await expect(
      setup.execute({ ...base, templates: [{ preset: 'BASIC' }] }),
    ).rejects.toMatchObject({
      response: { code: 'TRIP_PACKING_LIMIT', limit: 300 },
    });
    expect(packingSpies.createMany).not.toHaveBeenCalled();
  });
  it('SHOULD refuse a stranger traveler, an unreadable template AND a read only owner', async () => {
    await expect(
      setup.execute({ ...base, templates: [{ preset: 'BASIC' }], travelerId: 'nope' }),
    ).rejects.toBeDefined();

    templateSpies.findById.mockResolvedValue(null);
    await expect(
      setup.execute({ ...base, templates: [{ templateId: 'x' }] }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      setup.execute({
        ...base,
        accessibleOwners: archivedOwners,
        templates: [{ preset: 'BASIC' }],
      }),
    ).rejects.toBeDefined();
  });
});
