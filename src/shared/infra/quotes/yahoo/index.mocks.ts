const mocks = {
  chart: (overrides: Record<string, unknown> = {}) => ({
    chart: {
      result: [
        {
          meta: {
            chartPreviousClose: 37,
            currency: 'BRL',
            longName: 'Petrobras',
            regularMarketDayHigh: 38.5,
            regularMarketDayLow: 36.9,
            regularMarketPrice: 38,
            regularMarketTime: 1762272000,
            ...overrides,
          },
        },
      ],
    },
  }),
  events: {
    chart: {
      result: [
        {
          events: {
            dividends: {
              '1': { amount: 0.5, date: 1762128000 },
              '2': { amount: 0, date: 1762128000 },
            },
            splits: {
              '1': { date: 1762300800, denominator: 1, numerator: 2 },
              '2': { date: 1762300800, denominator: 10, numerator: 1 },
              '3': { date: 1762300800, denominator: 1, numerator: 1 },
            },
          },
          meta: { currency: 'USD' },
        },
      ],
    },
  },
};

export { mocks };
