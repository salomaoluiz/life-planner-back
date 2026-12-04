import { SUPPORTED_CURRENCIES } from '@finance/domain/enum/Currency';

import { TRIP_CURRENCIES } from './index';

describe('TRIP_CURRENCIES', () => {
  it('SHOULD be the finance currencies without BRL (a new finance currency is a conscious change here)', () => {
    expect([...TRIP_CURRENCIES]).toEqual(SUPPORTED_CURRENCIES.filter((code) => code !== 'BRL'));
  });
});
