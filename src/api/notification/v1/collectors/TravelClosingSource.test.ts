import { TravelClosingSource } from './TravelClosingSource';

const find = { execute: jest.fn() };
const setup = new TravelClosingSource(find as never);
const notice = {
  cardTitle: 'Visa',
  closingDay: 5,
  count: 5,
  creditCardId: 'card-1',
  dueDay: 12,
  invoiceMonth: '2027-03',
  recipientIds: ['u1'],
  tripId: 't1',
  tripName: 'Lisbon',
};
const request = { localDate: '2027-03-05', ownerNames: {}, owners: [], userIds: ['u1'] };

beforeEach(() => jest.resetAllMocks());

it('SHOULD notify on the closing date AND three days before the due date, never another day', async () => {
  find.execute.mockResolvedValue([notice]);

  const closed = await setup.collect(request);
  const due = await setup.collect({ ...request, localDate: '2027-03-09' });
  const none = await setup.collect({ ...request, localDate: '2027-03-07' });

  expect(closed[0]).toMatchObject({
    snapshot: { cardName: 'Visa', count: 5, offsetKey: 'CLOSED', tripName: 'Lisbon' },
    sourceId: 't1:card-1:2027-03:CLOSED',
    type: 'TRAVEL_CLOSING',
    userIds: ['u1'],
  });
  expect(due[0].snapshot).toMatchObject({ dueDay: '12', offsetKey: 'DUE' });
  expect(none).toEqual([]);
});

it('SHOULD stay quiet for the urgent step AND without users', async () => {
  expect(await setup.collect({ ...request, mode: 'urgent' })).toEqual([]);
  expect(await setup.collect({ ...request, userIds: [] })).toEqual([]);
  expect(find.execute).not.toHaveBeenCalled();
});
