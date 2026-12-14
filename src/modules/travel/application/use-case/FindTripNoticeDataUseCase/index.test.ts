import { noticeSpies, setup } from './index.mocks';

describe('FindTripNoticeDataUseCase (spec 157 section 11)', () => {
  it('SHOULD read the data of a page of users in one repository call', async () => {
    noticeSpies.findData.mockResolvedValue({ bookings: [], checklist: [], trips: [] });

    await expect(
      setup.execute({ from: '2027-02-01', to: '2027-02-20', userIds: ['u1', 'u2'] }),
    ).resolves.toEqual({ bookings: [], checklist: [], trips: [] });
    expect(noticeSpies.findData).toHaveBeenCalledWith(['u1', 'u2'], '2027-02-01', '2027-02-20');
  });

  it('SHOULD refuse an empty user list', async () => {
    await expect(
      setup.execute({ from: '2027-02-01', to: '2027-02-20', userIds: [] }),
    ).rejects.toBeDefined();
  });
});
