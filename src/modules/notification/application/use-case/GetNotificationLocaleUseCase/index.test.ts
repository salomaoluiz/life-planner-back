import { mocks, setup } from './index.mocks';

it('SHOULD return the locale of the user preferences in one read (spec 165)', async () => {
  mocks.notificationPreferenceRepository.find.mockResolvedValue({ locale: 'en-US' });

  await expect(setup.execute({ userId: 'user-1' })).resolves.toBe('en-US');
  expect(mocks.notificationPreferenceRepository.find).toHaveBeenCalledWith('user-1');
});
