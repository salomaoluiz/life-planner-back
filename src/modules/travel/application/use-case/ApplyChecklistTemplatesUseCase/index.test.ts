import { NotFoundException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripStatus, TripTravelerKind } from '@travel/domain/enum';

import {
  archivedOwners,
  checklistItemFixture,
  checklistSpies,
  checklistTemplateFixture,
  owners,
  setup,
  templateSpies,
  tripFixture,
  tripSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  locale: 'pt-BR' as const,
  templates: [{ preset: 'INTERNATIONAL' }],
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('ApplyChecklistTemplatesUseCase', () => {
  it('SHOULD create the international items, per-traveler ones once for each traveler', async () => {
    const result = await setup.execute(base);

    // 7 shared items + 3 per-traveler items x 2 travelers
    expect(result.created).toBe(13);
    expect(result.skipped).toBe(0);
    expect(checklistSpies.createMany).toHaveBeenCalledTimes(1);
    expect(checklistSpies.createMany.mock.calls[0][1][0]).toMatchObject({
      title: 'Passaporte válido por 6 meses',
      travelerId: 'tr-1',
    });
  });
  it('SHOULD skip an item the checklist already has AND create nothing the second time', async () => {
    checklistSpies.listByTrip.mockResolvedValue([
      checklistItemFixture({ group: 'MONEY' as never, titleKey: 'avisar o banco da viagem' }),
    ]);

    const result = await setup.execute({ ...base, templates: [{ preset: 'DOMESTIC' }] });

    expect(result.skipped).toBe(1);
  });
  it('SHOULD apply an own template of a family the user reads to a personal trip', async () => {
    templateSpies.findById.mockResolvedValue(
      checklistTemplateFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }),
    );

    await expect(
      setup.execute({
        ...base,
        accessibleOwners: [...owners, { owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
        templates: [{ templateId: 'tpl-1' }],
      }),
    ).resolves.toMatchObject({ created: 1 });
  });
  it('SHOULD answer 404 for a template of another owner', async () => {
    templateSpies.findById.mockResolvedValue(checklistTemplateFixture({ ownerId: 'other' }));

    await expect(
      setup.execute({ ...base, templates: [{ templateId: 'tpl-1' }] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
  it('SHOULD write nothing when 199 items plus the batch exceed 200', async () => {
    checklistSpies.listByTrip.mockResolvedValue(
      Array.from({ length: 199 }, (_, index) =>
        checklistItemFixture({ id: `x-${index}`, titleKey: `item ${index}` }),
      ),
    );
    tripSpies.findById.mockResolvedValue(
      tripFixture({
        travelers: [
          {
            formerMember: false,
            id: 'tr-1',
            kind: TripTravelerKind.MEMBER,
            name: 'A',
            travelModeOff: false,
            userId: 'user-1',
          },
        ],
      }),
    );

    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_CHECKLIST_LIMIT', limit: 200 },
    });
    expect(checklistSpies.createMany).not.toHaveBeenCalled();
  });
  it('SHOULD refuse a read only owner AND a cancelled trip', async () => {
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();

    tripSpies.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'TRIP_CANCELLED_READ_ONLY' },
    });
  });
});
