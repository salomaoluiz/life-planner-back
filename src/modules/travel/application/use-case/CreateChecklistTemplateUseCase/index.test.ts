import { ConflictException, ForbiddenException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { TripChecklistGroup } from '@travel/domain/enum';

import {
  archivedOwners,
  checklistTemplateFixture,
  owners,
  setup,
  templateSpies,
} from './index.mocks';

const base = {
  accessibleOwners: owners,
  items: [{ daysBefore: 7, group: TripChecklistGroup.MONEY, perTraveler: false, title: 'Bank' }],
  name: '  Europe   with kids ',
  ownerId: 'user-1',
  ownerType: OwnerType.USER,
  userId: 'user-1',
};

describe('CreateChecklistTemplateUseCase', () => {
  beforeEach(() => {
    templateSpies.findByNameKey.mockResolvedValue(null);
    templateSpies.countByOwner.mockResolvedValue(0);
    templateSpies.create.mockResolvedValue(checklistTemplateFixture());
  });

  it('SHOULD create the template with a normalized name AND its key', async () => {
    await setup.execute(base);

    expect(templateSpies.create).toHaveBeenCalledWith({
      createdBy: 'user-1',
      items: [{ daysBefore: 7, group: 'MONEY', notes: null, perTraveler: false, title: 'Bank' }],
      name: 'Europe with kids',
      nameKey: 'europe with kids',
      owner: OwnerType.USER,
      ownerId: 'user-1',
    });
  });
  it('SHOULD refuse a name used by another template, even with other accents (409)', async () => {
    templateSpies.findByNameKey.mockResolvedValue(checklistTemplateFixture());

    await expect(setup.execute(base)).rejects.toBeInstanceOf(ConflictException);
  });
  it('SHOULD refuse the 51st template AND an empty item list', async () => {
    templateSpies.countByOwner.mockResolvedValue(50);
    await expect(setup.execute(base)).rejects.toMatchObject({
      response: { code: 'CHECKLIST_TEMPLATES_LIMIT' },
    });

    templateSpies.countByOwner.mockResolvedValue(0);
    await expect(setup.execute({ ...base, items: [] })).rejects.toMatchObject({
      response: { code: 'CHECKLIST_TEMPLATE_EMPTY' },
    });
  });
  it('SHOULD refuse an owner the user does not belong to AND an archived family', async () => {
    await expect(setup.execute({ ...base, ownerId: 'other' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      setup.execute({ ...base, accessibleOwners: archivedOwners }),
    ).rejects.toBeDefined();
  });
});
