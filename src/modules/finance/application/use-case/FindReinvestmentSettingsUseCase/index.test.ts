import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

it('SHOULD read the settings of the owner AND return undefined when there is no row', async () => {
  await expect(setup.execute({ owner: OwnerType.USER, ownerId: 'user-1' })).resolves.toBe(
    mocks.settings,
  );
  expect(mocks.settingsRepository.findSettings).toHaveBeenCalledWith({
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });

  mocks.settingsRepository.findSettings.mockResolvedValueOnce(undefined);
  await expect(
    setup.execute({ owner: OwnerType.USER, ownerId: 'user-1' }),
  ).resolves.toBeUndefined();
});
