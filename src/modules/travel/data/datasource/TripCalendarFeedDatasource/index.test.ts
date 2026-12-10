import { TripCalendarFeedDatasource } from './index';

const model = {
  create: jest.fn(),
  deleteMany: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
};
const setup = new TripCalendarFeedDatasource({ client: { tripCalendarFeed: model } } as never);

beforeEach(() => jest.clearAllMocks());

describe('TripCalendarFeedDatasource', () => {
  it('SHOULD create, find and update through the model', async () => {
    model.create.mockResolvedValue('row');
    model.findUnique.mockResolvedValue('row');
    model.update.mockResolvedValue('row');

    await setup.create({ id: 'f', trip_id: 't', user_id: 'u' });
    await setup.findById('f');
    await setup.findByTripAndUser('t', 'u');
    await setup.update('f', { locale: 'en-US' });

    expect(model.create).toHaveBeenCalledWith({ data: { id: 'f', trip_id: 't', user_id: 'u' } });
    expect(model.findUnique).toHaveBeenCalledWith({ where: { id: 'f' } });
    expect(model.findUnique).toHaveBeenCalledWith({
      where: { trip_id_user_id: { trip_id: 't', user_id: 'u' } },
    });
    expect(model.update).toHaveBeenCalledWith({ data: { locale: 'en-US' }, where: { id: 'f' } });
  });

  it('SHOULD bump the version when rotating', async () => {
    const now = new Date('2027-01-01T00:00:00Z');

    await setup.rotate('f', now);

    expect(model.update).toHaveBeenCalledWith({
      data: { rotated_at: now, version: { increment: 1 } },
      where: { id: 'f' },
    });
  });

  it('SHOULD delete by trip and user', async () => {
    await setup.delete('t', 'u');

    expect(model.deleteMany).toHaveBeenCalledWith({ where: { trip_id: 't', user_id: 'u' } });
  });

  it('SHOULD touch only a stale or empty last fetch', async () => {
    const now = new Date('2027-01-01T00:10:00Z');
    const olderThan = new Date('2027-01-01T00:00:00Z');

    await setup.touchFetched('f', now, olderThan);

    expect(model.updateMany).toHaveBeenCalledWith({
      data: { last_fetched_at: now },
      where: { id: 'f', OR: [{ last_fetched_at: null }, { last_fetched_at: { lt: olderThan } }] },
    });
  });
});
