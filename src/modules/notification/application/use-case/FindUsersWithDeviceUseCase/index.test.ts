import { mocks, setup } from './index.mocks';

describe('FindUsersWithDeviceUseCase', () => {
  it('SHOULD return the users with an enabled device in ONE read', async () => {
    mocks.notificationDeviceRepository.findUserIdsWithDevice.mockResolvedValue(['a']);

    await expect(setup.execute({ userIds: ['a', 'b', 'a'] })).resolves.toEqual(new Set(['a']));
    expect(mocks.notificationDeviceRepository.findUserIdsWithDevice).toHaveBeenCalledTimes(1);
    expect(mocks.notificationDeviceRepository.findUserIdsWithDevice).toHaveBeenCalledWith([
      'a',
      'b',
    ]);
  });

  it('SHOULD NOT query without user ids', async () => {
    await expect(setup.execute({ userIds: [] })).resolves.toEqual(new Set());
    expect(mocks.notificationDeviceRepository.findUserIdsWithDevice).not.toHaveBeenCalled();
  });
});
