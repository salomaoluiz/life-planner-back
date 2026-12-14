import { defaultPreferences } from '@notification/domain/entity/NotificationPreferences';

import { mocks, setup } from './index.mocks';

describe('FindNotificationUsersUseCase (spec 157)', () => {
  it('SHOULD join the preferences with the family switches of each user', async () => {
    mocks.preferenceRepository.findMany.mockResolvedValue([
      defaultPreferences('u1'),
      defaultPreferences('u2'),
    ]);
    mocks.preferenceRepository.findDisabledFamilyIds.mockResolvedValue(
      new Map([['u1', new Set(['f1'])]]),
    );

    const users = await setup.execute({ userIds: ['u1', 'u2'] });

    expect(users[0].disabledFamilyIds).toEqual(new Set(['f1']));
    expect(users[1].disabledFamilyIds).toEqual(new Set());
  });

  it('SHOULD read nothing for no users', async () => {
    await expect(setup.execute({ userIds: [] })).resolves.toEqual([]);
    expect(mocks.preferenceRepository.findMany).not.toHaveBeenCalled();
  });
});
