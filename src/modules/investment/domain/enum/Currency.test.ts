import { SUPPORTED_CURRENCIES as FINANCE_CURRENCIES } from '@finance/domain/enum/Currency';

import { SUPPORTED_CURRENCIES } from './Currency';

// Spec 145: finance grew to 11 currencies; investment keeps its own (shorter) list, always inside finance's.
it('SHOULD only list currencies that finance supports', () => {
  for (const currency of SUPPORTED_CURRENCIES) {
    expect(FINANCE_CURRENCIES).toContain(currency);
  }
});
