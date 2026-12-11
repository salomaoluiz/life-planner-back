import { ConflictException, ForbiddenException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  checklistItemFixture,
  checklistSpies,
  checklistTemplateFixture,
  owners,
  setup,
  templateSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  name: 'Europe',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
  tripId: 'trip-1',
  userId: 'user-1',
};

describe('SaveTripChecklistAsTemplateUseCase', () => {
  beforeEach(() => {
    templateSpies.findByNameKey.mockResolvedValue(null);
    templateSpies.countByOwner.mockResolvedValue(0);
    templateSpies.create.mockResolvedValue(checklistTemplateFixture());
    checklistSpies.listByTrip.mockResolvedValue(
      ['tr-1', 'tr-2', 'tr-3'].map((travelerId, index) =>
        checklistItemFixture({
          doneAt: new Date(),
          doneBy: 'user-1',
          id: `p-${index}`,
          travelerId,
        }),
      ),
    );
  });

  it('SHOULD save one perTraveler passport item without responsible or done', async () => {
    await setup.execute(base);

    expect(templateSpies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ perTraveler: true, title: 'Passport' })],
        nameKey: 'europe',
      }),
    );
  });
  it('SHOULD refuse a trip with no item, a used name AND a foreign owner', async () => {
    checklistSpies.listByTrip.mockResolvedValue([]);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'CHECKLIST_TEMPLATE_EMPTY' },
    });

    checklistSpies.listByTrip.mockResolvedValue([checklistItemFixture()]);
    templateSpies.findByNameKey.mockResolvedValue(checklistTemplateFixture());
    await expect(setup.execute(base)).rejects.toBeInstanceOf(ConflictException);

    await expect(setup.execute({ ...base, ownerId: 'other' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it('SHOULD refuse more than 100 distinct items AND the 51st template', async () => {
    checklistSpies.listByTrip.mockResolvedValue(
      Array.from({ length: 101 }, (_, index) =>
        checklistItemFixture({ id: `i-${index}`, titleKey: `item ${index}` }),
      ),
    );
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'CHECKLIST_TEMPLATE_TOO_LARGE' },
    });

    checklistSpies.listByTrip.mockResolvedValue([checklistItemFixture()]);
    templateSpies.countByOwner.mockResolvedValue(50);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'CHECKLIST_TEMPLATES_LIMIT' },
    });
  });
});
