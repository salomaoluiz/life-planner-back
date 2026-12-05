import { HttpException, NotFoundException } from '@nestjs/common';

import { mocks, setup, spies } from './index.mocks';

describe('GetFxRateForDateUseCase (spec 145 FR 12)', () => {
  it('SHOULD answer from the stored history without calling a provider', async () => {
    spies.quotes.findFxHistory.mockResolvedValue([
      { date: '2026-04-14', pair: 'EUR-BRL', rate: '6.100000', source: 'PTAX' },
    ]);

    const result = await setup.execute(mocks.input);

    expect(result).toMatchObject({
      currency: 'EUR',
      date: '2026-04-14',
      rate: '6.100000',
      source: 'PTAX',
    });
    expect(spies.awesome.getDailyRate).not.toHaveBeenCalled();
    expect(spies.quotes.saveFxHistory).not.toHaveBeenCalled();
  });

  it('SHOULD fetch AwesomeAPI AND store the rate once per pair and day', async () => {
    spies.awesome.getDailyRate.mockResolvedValue(mocks.quote);

    const result = await setup.execute(mocks.input);

    expect(result).toMatchObject({ rate: '6.123400', source: 'AWESOMEAPI' });
    expect(spies.quotes.saveFxHistory).toHaveBeenCalledWith([
      { date: '2026-04-14', pair: 'EUR-BRL', rate: '6.123400', source: 'AWESOMEAPI' },
    ]);
  });

  it('SHOULD fall back to PTAX WHEN AwesomeAPI fails', async () => {
    spies.awesome.getDailyRate.mockRejectedValue(new Error('503'));
    spies.ptax.getDailyRate.mockResolvedValue({ ...mocks.quote, rate: '6.1', source: 'PTAX' });

    const result = await setup.execute(mocks.input);

    expect(result.source).toBe('PTAX');
    expect(spies.quotes.saveFxHistory).toHaveBeenCalledWith([
      { date: '2026-04-14', pair: 'EUR-BRL', rate: '6.1', source: 'PTAX' },
    ]);
  });

  it('SHOULD answer 404 FX_RATE_UNAVAILABLE WHEN both sources fail AND store nothing', async () => {
    spies.awesome.getDailyRate.mockRejectedValue(new Error('503'));
    spies.ptax.getDailyRate.mockRejectedValue(new Error('503'));

    await expect(setup.execute(mocks.input)).rejects.toThrow(NotFoundException);
    expect(spies.quotes.saveFxHistory).not.toHaveBeenCalled();
  });

  it('SHOULD read today for a future date', async () => {
    spies.awesome.getDailyRate.mockResolvedValue(mocks.quote);

    const result = await setup.execute({ ...mocks.input, date: '2027-01-01' });

    expect(spies.awesome.getDailyRate).toHaveBeenCalledWith('EUR', '2026-04-20');
    expect(result.date).toBe('2027-01-01');
  });

  it('SHOULD answer 429 after 30 reads in a minute for the same user only', async () => {
    spies.quotes.findFxHistory.mockResolvedValue([
      { date: '2026-04-14', pair: 'EUR-BRL', rate: '6.1', source: 'PTAX' },
    ]);

    for (let call = 0; call < 30; call += 1) {
      await setup.execute(mocks.input);
    }

    await expect(setup.execute(mocks.input)).rejects.toThrow(HttpException);
    await expect(setup.execute({ ...mocks.input, userId: 'user-2' })).resolves.toBeDefined();
  });

  it('SHOULD refuse a malformed currency or date', async () => {
    await expect(setup.execute({ ...mocks.input, currency: 'eur' })).rejects.toThrow();
    await expect(setup.execute({ ...mocks.input, date: '14/04/2026' })).rejects.toThrow();
  });
});
