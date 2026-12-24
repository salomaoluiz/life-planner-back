import { Test } from '@nestjs/testing';

import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { GetNotificationPreferencesUseCase } from '@notification/application/use-case/GetNotificationPreferencesUseCase';

const spies = { families: jest.fn(), icons: jest.fn(), preferences: jest.fn() };

async function setup(): Promise<RoutineContextService> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RoutineContextService,
      { provide: GetUserFamilyAccessUseCase, useValue: { execute: spies.families } },
      { provide: GetNotificationPreferencesUseCase, useValue: { execute: spies.preferences } },
      { provide: GetCategoryIconsUseCase, useValue: { execute: spies.icons } },
    ],
  }).compile();

  return module.get(RoutineContextService);
}

describe('RoutineContextService', () => {
  it('SHOULD resolve the readable owners and the family names', async () => {
    const service = await setup();

    spies.families.mockResolvedValue([{ archived: true, familyId: 'fam-1', name: 'Family One' }]);

    const { accessibleOwners, familyNames } = await service.access('user-1');

    expect(accessibleOwners).toEqual([
      { owner: 'USER', ownerId: 'user-1' },
      { archived: true, owner: 'FAMILY', ownerId: 'fam-1' },
    ]);
    expect(familyNames.get('fam-1')).toBe('Family One');
  });

  it('SHOULD read the clock in the time zone of the preferences', async () => {
    const service = await setup();

    spies.preferences.mockResolvedValue({ preferences: { timeZone: 'Asia/Tokyo' } });

    const clock = await service.clock('user-1');

    expect(clock.timeZone).toBe('Asia/Tokyo');
    expect(clock.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(clock.minutes).toBeGreaterThanOrEqual(0);
  });

  it('SHOULD read the icon catalog only when an icon is sent', async () => {
    const service = await setup();

    spies.icons.mockResolvedValue([{ name: 'home' }, { name: 'dog' }]);

    await expect(service.iconCatalog(undefined)).resolves.toBeUndefined();
    await expect(service.iconCatalog('home')).resolves.toEqual(['home', 'dog']);
    expect(spies.icons).toHaveBeenCalledTimes(1);
  });
});
