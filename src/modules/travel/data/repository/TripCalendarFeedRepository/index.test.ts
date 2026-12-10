import { TripCalendarFeedRepository } from './index';

const row = {
  created_at: new Date('2027-01-01T00:00:00Z'),
  id: 'f-1',
  include_itinerary: true,
  include_trip: false,
  last_fetched_at: null,
  locale: 'en-US',
  rotated_at: null,
  trip_id: 't-1',
  user_id: 'u-1',
  version: 2,
};
const datasource = {
  create: jest.fn(),
  delete: jest.fn(),
  findById: jest.fn(),
  findByTripAndUser: jest.fn(),
  rotate: jest.fn(),
  touchFetched: jest.fn(),
  update: jest.fn(),
};
const setup = new TripCalendarFeedRepository(datasource as never);
const entity = {
  createdAt: row.created_at,
  id: 'f-1',
  includeItinerary: true,
  includeTrip: false,
  lastFetchedAt: null,
  locale: 'en-US',
  rotatedAt: null,
  tripId: 't-1',
  userId: 'u-1',
  version: 2,
};

beforeEach(() => jest.clearAllMocks());

describe('TripCalendarFeedRepository', () => {
  it('SHOULD create with a new id AND map the row', async () => {
    datasource.create.mockResolvedValue(row);

    await expect(
      setup.create('t-1', 'u-1', { includeItinerary: true, includeTrip: false, locale: 'en-US' }),
    ).resolves.toEqual(entity);
    expect(datasource.create).toHaveBeenCalledWith({
      id: expect.any(String),
      include_itinerary: true,
      include_trip: false,
      locale: 'en-US',
      trip_id: 't-1',
      user_id: 'u-1',
    });
  });

  it('SHOULD find by id and by trip and user, or null', async () => {
    datasource.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    datasource.findByTripAndUser.mockResolvedValueOnce(row).mockResolvedValueOnce(null);

    await expect(setup.findById('f-1')).resolves.toEqual(entity);
    await expect(setup.findById('x')).resolves.toBeNull();
    await expect(setup.findByTripAndUser('t-1', 'u-1')).resolves.toEqual(entity);
    await expect(setup.findByTripAndUser('t-1', 'x')).resolves.toBeNull();
  });

  it('SHOULD update only the given fields', async () => {
    datasource.update.mockResolvedValue(row);

    await setup.update('f-1', { includeTrip: false });

    expect(datasource.update).toHaveBeenCalledWith('f-1', { include_trip: false });
  });

  it('SHOULD rotate, delete and touch through the datasource', async () => {
    datasource.rotate.mockResolvedValue(row);
    const now = new Date();

    await expect(setup.rotate('f-1')).resolves.toEqual(entity);
    await setup.delete('t-1', 'u-1');
    await setup.touchFetched('f-1', now, now);

    expect(datasource.rotate).toHaveBeenCalledWith('f-1', expect.any(Date));
    expect(datasource.delete).toHaveBeenCalledWith('t-1', 'u-1');
    expect(datasource.touchFetched).toHaveBeenCalledWith('f-1', now, now);
  });
});
