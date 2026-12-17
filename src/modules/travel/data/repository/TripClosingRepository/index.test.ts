import { TripClosingRepository } from './index';

const preference = { findUnique: jest.fn(), upsert: jest.fn() };
const trip = { findUnique: jest.fn(), updateMany: jest.fn() };
const setup = new TripClosingRepository({
  client: { trip, tripClosingPreference: preference },
} as never);

beforeEach(() => jest.resetAllMocks());

describe('iof preference', () => {
  it('SHOULD default to 3.50% AND read the stored value', async () => {
    preference.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ iof_bp: 438 });

    expect(await setup.getIofBp('u1')).toBe(350);
    expect(await setup.getIofBp('u1')).toBe(438);
  });

  it('SHOULD upsert the value', async () => {
    await setup.setIofBp('u1', 100);

    expect(preference.upsert).toHaveBeenCalledWith({
      create: { iof_bp: 100, user_id: 'u1' },
      update: { iof_bp: 100 },
      where: { user_id: 'u1' },
    });
  });
});

describe('syncClosedAt', () => {
  it('SHOULD set the date only while it is null AND return what is stored', async () => {
    const stored = new Date('2027-04-21T00:00:00Z');
    trip.findUnique.mockResolvedValue({ closed_at: stored });

    expect(await setup.syncClosedAt('t1', true)).toBe(stored);
    expect(trip.updateMany).toHaveBeenCalledWith({
      data: { closed_at: expect.any(Date) },
      where: { closed_at: null, id: 't1' },
    });
  });

  it('SHOULD clear it only while it is set', async () => {
    trip.findUnique.mockResolvedValue(null);

    expect(await setup.syncClosedAt('t1', false)).toBeNull();
    expect(trip.updateMany).toHaveBeenCalledWith({
      data: { closed_at: null },
      where: { closed_at: { not: null }, id: 't1' },
    });
  });
});
