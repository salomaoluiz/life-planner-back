import { Test } from '@nestjs/testing';

import { Database } from '@shared/infra/db/Database';

import { TripItineraryRepository } from './index';

const spies = {
  countAllByDay: jest.fn(),
  countByDay: jest.fn(),
  countByTrip: jest.fn(),
  createItem: jest.fn(),
  deleteDay: jest.fn(),
  deleteItem: jest.fn(),
  deleteItems: jest.fn(),
  findItem: jest.fn(),
  listDays: jest.fn(),
  listItems: jest.fn(),
  lockTrip: jest.fn(),
  setOrder: jest.fn(),
  updateItem: jest.fn(),
  upsertDay: jest.fn(),
};
const runInTransaction = jest.fn();
const row = {
  day: new Date('2027-04-14T00:00:00.000Z'),
  end_time: new Date('1970-01-01T12:30:00.000Z'),
  id: 'i-1',
  kind: 'PLACE',
  notes: 'tickets',
  place_id: 'p-1',
  position: 2,
  start_time: new Date('1970-01-01T11:00:00.000Z'),
  title: null,
  trip_id: 't-1',
};
const write = {
  day: '2027-04-15',
  endTime: '12:30',
  kind: 'PLACE' as never,
  notes: 'tickets',
  placeId: 'p-1',
  startTime: '11:00',
  title: null,
};

let setup: TripItineraryRepository;

beforeEach(async () => {
  jest.resetAllMocks();
  runInTransaction.mockImplementation(async (work: () => Promise<unknown>) => work());

  const module = await Test.createTestingModule({
    providers: [
      TripItineraryRepository,
      { provide: 'ITripItineraryDatasource', useValue: spies },
      { provide: Database, useValue: { runInTransaction } },
    ],
  }).compile();

  setup = module.get(TripItineraryRepository);
});

describe('TripItineraryRepository', () => {
  it('SHOULD map a row to the entity with ISO day and HH:mm times', async () => {
    spies.listItems.mockResolvedValue([
      row,
      { ...row, end_time: null, id: 'i-2', start_time: null },
    ]);

    await expect(setup.listItems('t-1')).resolves.toEqual([
      {
        day: '2027-04-14',
        endTime: '12:30',
        id: 'i-1',
        kind: 'PLACE',
        notes: 'tickets',
        placeId: 'p-1',
        position: 2,
        startTime: '11:00',
        title: null,
        tripId: 't-1',
      },
      expect.objectContaining({ endTime: null, id: 'i-2', startTime: null }),
    ]);
  });

  it('SHOULD create an item at the end of its day', async () => {
    spies.countAllByDay.mockResolvedValue(4);
    spies.createItem.mockResolvedValue(row);

    await setup.createItem('t-1', write, 'user-1');

    expect(spies.createItem).toHaveBeenCalledWith({
      created_by: 'user-1',
      day: new Date('2027-04-15T00:00:00.000Z'),
      end_time: new Date('1970-01-01T12:30:00.000Z'),
      kind: 'PLACE',
      notes: 'tickets',
      place_id: 'p-1',
      position: 4,
      start_time: new Date('1970-01-01T11:00:00.000Z'),
      title: null,
      trip_id: 't-1',
    });
  });

  it('SHOULD put a moved item at the end of the new day AND keep the position when it stays', async () => {
    spies.findItem.mockResolvedValue(row);
    spies.countAllByDay.mockResolvedValue(5);
    spies.updateItem.mockResolvedValue(row);

    await setup.saveItem('i-1', write);

    expect(spies.updateItem).toHaveBeenLastCalledWith(
      'i-1',
      expect.objectContaining({ position: 5 }),
    );

    await setup.saveItem('i-1', { ...write, day: '2027-04-14' });

    expect(spies.updateItem.mock.calls[1][1]).not.toHaveProperty('position');
  });

  it('SHOULD find, count, delete, upsert days AND set the order', async () => {
    spies.findItem.mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    spies.countByTrip.mockResolvedValue(7);
    spies.listDays.mockResolvedValue([
      {
        date: new Date('2027-04-14T00:00:00.000Z'),
        destination_id: 'd-1',
        id: 'dy',
        title: null,
        trip_id: 't-1',
      },
    ]);
    spies.upsertDay.mockResolvedValue({
      date: new Date('2027-04-14T00:00:00.000Z'),
      destination_id: null,
      id: 'dy',
      title: 'Arrival',
      trip_id: 't-1',
    });

    await expect(setup.findItem('x')).resolves.toBeNull();
    await expect(setup.findItem('i-1')).resolves.toMatchObject({ id: 'i-1' });
    await expect(setup.countByTrip('t-1')).resolves.toBe(7);
    await expect(setup.listDays('t-1')).resolves.toEqual([
      { date: '2027-04-14', destinationId: 'd-1', id: 'dy', title: null, tripId: 't-1' },
    ]);
    await expect(
      setup.upsertDay('t-1', '2027-04-14', { destinationId: null, title: 'Arrival' }),
    ).resolves.toMatchObject({ title: 'Arrival' });
    await setup.deleteDay('t-1', '2027-04-14');
    await setup.deleteItem('i-1');
    await setup.setOrder(['a', 'b']);

    expect(spies.deleteDay).toHaveBeenCalledWith('t-1', new Date('2027-04-14T00:00:00.000Z'));
    expect(spies.deleteItem).toHaveBeenCalledWith('i-1');
    expect(spies.setOrder).toHaveBeenCalledWith(['a', 'b']);
  });

  it('SHOULD run the work in a transaction holding the lock of the trip', async () => {
    const order: string[] = [];

    spies.lockTrip.mockImplementation(async () => order.push('lock'));

    await expect(
      setup.withTripLock('t-1', async () => {
        order.push('work');

        return 'done';
      }),
    ).resolves.toBe('done');
    expect(order).toEqual(['lock', 'work']);
    expect(spies.lockTrip).toHaveBeenCalledWith('t-1');
  });
});

describe('TripItineraryRepository booking items (spec 151)', () => {
  it('SHOULD create a booking item at the end of the day counting every item', async () => {
    spies.countAllByDay.mockResolvedValue(3);
    spies.createItem.mockResolvedValue({
      ...row,
      booking_event: 'START',
      booking_id: 'b-1',
      kind: 'BOOKING',
      place_id: null,
    });

    const created = await setup.createBookingItem(
      't-1',
      { bookingEvent: 'START' as never, bookingId: 'b-1', day: '2027-04-14', startTime: '15:00' },
      'user-1',
    );

    expect(spies.createItem).toHaveBeenCalledWith(
      expect.objectContaining({
        booking_event: 'START',
        booking_id: 'b-1',
        kind: 'BOOKING',
        position: 3,
        trip_id: 't-1',
      }),
    );
    expect(created).toMatchObject({ bookingEvent: 'START', bookingId: 'b-1' });
  });

  it('SHOULD move a booking item to the end of another day AND delete several items', async () => {
    spies.findItem.mockResolvedValue({ ...row, trip_id: 't-1' });
    spies.countAllByDay.mockResolvedValue(2);
    spies.updateItem.mockResolvedValue(row);

    await setup.moveBookingItem('i-1', '2027-04-15', '09:00');
    await setup.deleteItems(['i-1', 'i-2']);
    await setup.deleteItems([]);

    expect(spies.updateItem).toHaveBeenCalledWith('i-1', expect.objectContaining({ position: 2 }));
    expect(spies.deleteItems).toHaveBeenCalledTimes(1);
  });
});
