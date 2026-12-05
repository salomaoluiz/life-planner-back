import { Test } from '@nestjs/testing';

import { quoteRepositorySpies } from '@investment/domain/entity/mocks/investment.fixture';

import { GetFxRatesOnOrBeforeUseCase } from './index';

const quotes = quoteRepositorySpies();
let setup: GetFxRatesOnOrBeforeUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [GetFxRatesOnOrBeforeUseCase, { provide: 'IQuoteRepository', useValue: quotes }],
  }).compile();

  setup = module.get(GetFxRatesOnOrBeforeUseCase);
});

describe('GetFxRatesOnOrBeforeUseCase (spec 145 rule 21)', () => {
  it('SHOULD read every pair in ONE query AND pick the latest row on or before each date', async () => {
    quotes.findFxHistoryOfPairs.mockResolvedValue([
      { date: '2027-03-01', pair: 'EUR-BRL', rate: '6.0', source: 'PTAX' },
      { date: '2027-03-09', pair: 'EUR-BRL', rate: '6.1', source: 'PTAX' },
      { date: '2027-03-12', pair: 'EUR-BRL', rate: '6.3', source: 'PTAX' },
      { date: '2027-03-10', pair: 'USD-BRL', rate: '5.5', source: 'PTAX' },
    ]);

    const result = await setup.execute({
      needs: [
        { currency: 'EUR', date: '2027-03-10' },
        { currency: 'EUR', date: '2027-03-12' },
        { currency: 'USD', date: '2027-03-10' },
      ],
    });

    expect(quotes.findFxHistoryOfPairs).toHaveBeenCalledTimes(1);
    expect(quotes.findFxHistoryOfPairs).toHaveBeenCalledWith(
      ['EUR-BRL', 'USD-BRL'],
      '2027-02-08',
      '2027-03-12',
    );
    expect(result).toEqual([
      { currency: 'EUR', date: '2027-03-10', rate: '6.1' },
      { currency: 'EUR', date: '2027-03-12', rate: '6.3' },
      { currency: 'USD', date: '2027-03-10', rate: '5.5' },
    ]);
  });

  it('SHOULD leave out a need with no row inside the 30 day window AND not query for no needs', async () => {
    quotes.findFxHistoryOfPairs.mockResolvedValue([
      { date: '2027-01-01', pair: 'EUR-BRL', rate: '6.0', source: 'PTAX' },
    ]);

    expect(await setup.execute({ needs: [{ currency: 'EUR', date: '2027-03-10' }] })).toEqual([]);

    quotes.findFxHistoryOfPairs.mockClear();

    expect(await setup.execute({ needs: [] })).toEqual([]);
    expect(quotes.findFxHistoryOfPairs).not.toHaveBeenCalled();
  });
});
