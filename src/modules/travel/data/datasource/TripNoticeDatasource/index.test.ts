import { TripNoticeDatasource } from './index';

const client = {
  trip: { findMany: jest.fn() },
  tripBooking: { findMany: jest.fn() },
  tripBudgetNoticeState: { deleteMany: jest.fn(), findMany: jest.fn(), upsert: jest.fn() },
  tripChecklistItem: { findMany: jest.fn() },
  tripTraveler: { findFirst: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
};
const setup = new TripNoticeDatasource({ client } as never);

beforeEach(() => jest.clearAllMocks());

describe('TripNoticeDatasource', () => {
  it('SHOULD find PLANNING and IN_PROGRESS trips of the users inside the window', async () => {
    await setup.findTrips(['u1'], '2027-02-01', '2027-02-20');

    expect(client.trip.findMany.mock.calls[0][0].where).toMatchObject({
      status: { in: ['PLANNING', 'IN_PROGRESS'] },
      travelers: { some: { kind: 'MEMBER', user_id: { in: ['u1'] } } },
    });
  });

  it('SHOULD read the uncancelled bookings and the open checklist items of the trips', async () => {
    await setup.findBookings(['t1']);
    await setup.findChecklist(['t1']);

    expect(client.tripBooking.findMany.mock.calls[0][0].where).toEqual({
      status: { not: 'CANCELLED' },
      trip_id: { in: ['t1'] },
    });
    expect(client.tripChecklistItem.findMany.mock.calls[0][0].where).toMatchObject({
      done_at: null,
    });
  });

  it('SHOULD read and write the mute of the member traveler', async () => {
    client.tripTraveler.findFirst.mockResolvedValueOnce({ notifications_muted: true });
    client.tripTraveler.findFirst.mockResolvedValueOnce(null);
    client.tripTraveler.updateMany.mockResolvedValue({ count: 1 });

    await expect(setup.isMuted('t1', 'u1')).resolves.toBe(true);
    await expect(setup.isMuted('t1', 'u2')).resolves.toBeNull();
    await expect(setup.setMuted('t1', 'u1', false)).resolves.toBe(1);
    expect(client.tripTraveler.updateMany).toHaveBeenCalledWith({
      data: { notifications_muted: false },
      where: { kind: 'MEMBER', trip_id: 't1', user_id: 'u1' },
    });
  });

  it('SHOULD upsert, read and purge the budget states', async () => {
    client.tripBudgetNoticeState.deleteMany.mockResolvedValue({ count: 3 });

    await setup.saveBudgetState('t1', 'u1', 'OVER');
    await setup.getBudgetStates(['t1'], ['u1']);

    await expect(setup.deleteBudgetStatesOfMember('u1', 'f1')).resolves.toBe(3);
    expect(client.tripBudgetNoticeState.upsert.mock.calls[0][0].where).toEqual({
      trip_id_user_id: { trip_id: 't1', user_id: 'u1' },
    });
  });

  it('SHOULD list the distinct unmuted member users of the window', async () => {
    client.tripTraveler.findMany.mockResolvedValue([{ user_id: 'u1' }, { user_id: null }]);

    await expect(setup.findReminderUserIds('2027-02-08', '2027-02-13')).resolves.toEqual(['u1']);
    expect(client.tripTraveler.findMany.mock.calls[0][0].where).toMatchObject({
      kind: 'MEMBER',
      notifications_muted: false,
    });
  });
});
