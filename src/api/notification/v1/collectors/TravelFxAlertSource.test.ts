import { TravelFxAlertSource } from './TravelFxAlertSource';

const alerts = { execute: jest.fn() };
const sent = { execute: jest.fn() };
const fxDate = { execute: jest.fn() };
const fxRates = { execute: jest.fn() };
const access = { execute: jest.fn() };
const valuation = { figures: jest.fn() };
const source = new TravelFxAlertSource(
  alerts as never,
  sent as never,
  fxDate as never,
  fxRates as never,
  access as never,
  valuation as never,
);
const request = {
  localDate: '2026-12-16',
  mode: 'urgent' as const,
  ownerNames: {},
  owners: [],
  userIds: ['user-1', 'user-2'],
};
const alert = {
  alertLastSentOn: null,
  alertRate: '5.500000',
  currency: 'USD',
  endDate: '2027-05-20',
  owner: 'USER',
  ownerId: 'user-1',
  startDate: '2027-05-10',
  targetAmount: 150000,
  tripId: 'trip-1',
  tripName: 'Nova York',
  userIds: ['user-1', 'user-9'],
};

beforeEach(() => {
  jest.resetAllMocks();
  alerts.execute.mockResolvedValue([alert]);
  fxRates.execute.mockResolvedValue([{ currency: 'USD', date: '2026-12-16', rate: '5.480000' }]);
  access.execute.mockResolvedValue([]);
  valuation.figures.mockResolvedValue({ purchases: [{ received: 90000 }] });
});

describe('TravelFxAlertSource', () => {
  it('SHOULD answer nothing outside the urgent step or without users', async () => {
    await expect(source.collect({ ...request, mode: 'summary' })).resolves.toEqual([]);
    await expect(source.collect({ ...request, userIds: [] })).resolves.toEqual([]);
    expect(alerts.execute).not.toHaveBeenCalled();
  });

  it('SHOULD notify the traveler once WHEN the rate is at or below the alert AND store the day', async () => {
    const items = await source.collect(request);

    expect(items).toEqual([
      expect.objectContaining({
        sourceId: 'trip-1',
        state: 'DUE_TODAY',
        type: 'TRAVEL_FX_ALERT',
        userIds: ['user-1'],
      }),
    ]);
    expect(items[0].snapshot).toMatchObject({ currency: 'USD', left: 'USD 600', rate: '5.480000' });
    expect(sent.execute).toHaveBeenCalledWith({ day: expect.any(String), tripId: 'trip-1' });
    expect(fxDate.execute).not.toHaveBeenCalled();
  });

  it('SHOULD skip the alert already sent today, a rate above it, a finished plan and users of other groups', async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
      new Date(),
    );

    alerts.execute.mockResolvedValue([{ ...alert, alertLastSentOn: today }]);
    await expect(source.collect(request)).resolves.toEqual([]);

    alerts.execute.mockResolvedValue([alert]);
    fxRates.execute.mockResolvedValue([{ currency: 'USD', date: '2026-12-16', rate: '5.600000' }]);
    await expect(source.collect(request)).resolves.toEqual([]);

    fxRates.execute.mockResolvedValue([{ currency: 'USD', date: '2026-12-16', rate: '5.480000' }]);
    valuation.figures.mockResolvedValue({ purchases: [{ received: 150000 }] });
    await expect(source.collect(request)).resolves.toEqual([]);

    alerts.execute.mockResolvedValue([{ ...alert, userIds: ['user-9'] }]);
    await expect(source.collect(request)).resolves.toEqual([]);
    expect(sent.execute).not.toHaveBeenCalled();
  });

  it('SHOULD fetch the pairs other than USD itself AND survive a provider failure or a failed read', async () => {
    alerts.execute.mockResolvedValue([{ ...alert, currency: 'EUR' }]);
    fxRates.execute.mockResolvedValue([{ currency: 'EUR', date: '2026-12-16', rate: '6.000000' }]);
    fxDate.execute.mockRejectedValue(new Error('provider down'));

    await expect(source.collect(request)).resolves.toEqual([]);
    expect(fxDate.execute).toHaveBeenCalledWith(expect.objectContaining({ currency: 'EUR' }));

    fxRates.execute.mockResolvedValue([{ currency: 'EUR', date: '2026-12-16', rate: '5.000000' }]);
    valuation.figures.mockRejectedValue(new Error('boom'));
    await expect(source.collect(request)).resolves.toEqual([]);
  });
});
