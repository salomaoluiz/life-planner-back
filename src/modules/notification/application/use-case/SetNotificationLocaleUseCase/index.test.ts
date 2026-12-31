import { mocks, setup } from './index.mocks';

it('SHOULD save only the locale of the user preferences (fix 14)', async () => {
  await setup.execute({ locale: 'pt-BR', userId: 'user-1' });

  expect(mocks.notificationPreferenceRepository.save).toHaveBeenCalledWith('user-1', {
    locale: 'pt-BR',
  });
});
