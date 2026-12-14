import { noticeSpies, setup } from './index.mocks';

describe('FindTripReminderUsersUseCase (spec 157 FR 9)', () => {
  it('SHOULD give the user ids of the window', async () => {
    noticeSpies.findReminderUserIds.mockResolvedValue(['u1', 'u2']);

    await expect(setup.execute({ from: '2027-02-08', to: '2027-02-13' })).resolves.toEqual([
      'u1',
      'u2',
    ]);
    expect(noticeSpies.findReminderUserIds).toHaveBeenCalledWith('2027-02-08', '2027-02-13');
  });

  it('SHOULD refuse a bad day', async () => {
    await expect(setup.execute({ from: 'x', to: '2027-02-13' })).rejects.toBeDefined();
  });
});
