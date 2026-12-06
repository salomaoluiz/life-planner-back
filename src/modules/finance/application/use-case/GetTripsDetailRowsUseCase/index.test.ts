import { mocks, setup } from './index.mocks';

describe('execute', () => {
  it('SHOULD group the effective rows per trip AND give an empty list to a trip without rows', async () => {
    mocks.tripRepository.findRowsByTrips.mockResolvedValue([
      { row: mocks.row({ value: 1000 }), tripId: 't1' },
      { row: mocks.row({ projected: true, value: 5 }), tripId: 't1' },
    ]);

    const result = await setup.execute({ tripIds: ['t1', 't2'] });

    expect(result.rows.t1).toEqual([expect.objectContaining({ brl: 1000 })]);
    expect(result.rows.t2).toEqual([]);
    expect(result.approxMissing).toEqual({ t1: 0, t2: 0 });
    expect(mocks.tripRepository.findRowsByTrips).toHaveBeenCalledTimes(1);
  });

  it('SHOULD convert a foreign row with ONE batched rate read AND count a row without rate', async () => {
    const resolveRates = jest
      .fn()
      .mockResolvedValue([{ currency: 'USD', date: '2027-04-13', rate: '5.00' }]);

    mocks.tripRepository.findRowsByTrips.mockResolvedValue([
      { row: mocks.row({ currency: 'USD', date: '2027-04-13', value: 1000 }), tripId: 't1' },
      { row: mocks.row({ currency: 'EUR', date: '2027-04-13', value: 1000 }), tripId: 't1' },
    ]);

    const result = await setup.execute({ resolveRates, tripIds: ['t1'] });

    expect(resolveRates).toHaveBeenCalledTimes(1);
    expect(result.rows.t1).toEqual([expect.objectContaining({ brl: 5000, currency: 'USD' })]);
    expect(result.approxMissing.t1).toBe(1);
  });
});
