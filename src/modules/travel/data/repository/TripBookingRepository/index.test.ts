import { Test } from '@nestjs/testing';

import { bookingFixture } from '@travel/domain/entity/mocks/booking.fixture';

import { TripBookingRepository } from './index';

const spies = {
  count: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  findById: jest.fn(),
  list: jest.fn(),
  update: jest.fn(),
};
const row = {
  address: null,
  all_travelers: false,
  confirmation_code: 'HB-1',
  created_at: new Date('2026-12-01T10:00:00.000Z'),
  currency: 'BRL',
  destination_id: null,
  end_date: new Date('2027-04-16T00:00:00.000Z'),
  end_time: new Date('1970-01-01T11:00:00.000Z'),
  flight_number: null,
  from_place: null,
  id: 'b-1',
  kind: 'LODGING',
  notes: null,
  pay_at_property: false,
  phone: null,
  start_date: new Date('2027-04-13T00:00:00.000Z'),
  start_time: new Date('1970-01-01T15:00:00.000Z'),
  status: 'CONFIRMED',
  supplier: null,
  title: 'Hotel',
  to_place: null,
  total_amount: BigInt(342000),
  travelers: [{ traveler_id: 'tr-1' }],
  trip_id: 't-1',
  url: null,
};

let setup: TripBookingRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [TripBookingRepository, { provide: 'ITripBookingDatasource', useValue: spies }],
  }).compile();

  setup = module.get(TripBookingRepository);
});

describe('TripBookingRepository', () => {
  it('SHOULD map a row to the entity (days, times, bigint total, travelers)', async () => {
    spies.findById.mockResolvedValue(row);
    spies.list.mockResolvedValue([row]);

    const entity = await setup.findById('b-1');

    expect(entity).toMatchObject({
      allTravelers: false,
      endDate: '2027-04-16',
      endTime: '11:00',
      startDate: '2027-04-13',
      startTime: '15:00',
      totalAmount: 342000,
      travelerIds: ['tr-1'],
      tripId: 't-1',
    });
    await expect(setup.listByTrip('t-1')).resolves.toHaveLength(1);
    spies.findById.mockResolvedValue(null);
    await expect(setup.findById('b-9')).resolves.toBeNull();
  });

  it('SHOULD write days, times AND the total, and links travelers only for a subset', async () => {
    spies.create.mockResolvedValue(row);
    spies.update.mockResolvedValue(row);
    spies.count.mockResolvedValue(2);

    const { createdAt, id, tripId, ...write } = bookingFixture({
      allTravelers: false,
      currency: 'BRL',
      totalAmount: 100,
      travelerIds: ['tr-9'],
    });

    void createdAt;
    void id;
    void tripId;
    await setup.create('t-1', write, 'user-1');
    await setup.save('b-1', { ...write, allTravelers: true });
    await setup.delete('b-1');

    expect(spies.create).toHaveBeenCalledWith(
      expect.objectContaining({
        created_by: 'user-1',
        start_date: new Date('2027-04-13T00:00:00.000Z'),
        start_time: new Date('1970-01-01T15:00:00.000Z'),
        total_amount: BigInt(100),
        trip_id: 't-1',
      }),
      ['tr-9'],
    );
    expect(spies.update).toHaveBeenCalledWith('b-1', expect.anything(), []);
    expect(spies.delete).toHaveBeenCalledWith('b-1');
    await expect(setup.countByTrip('t-1')).resolves.toBe(2);
  });
});
