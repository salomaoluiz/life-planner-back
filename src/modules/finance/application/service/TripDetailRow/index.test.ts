import { tripRow } from '@finance/domain/entity/mocks/TripLink.fixture';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';

import { detailRowsOf, effectiveNeeds, rateMap, toBrl, toDetailRow } from './index';

describe('TripDetailRow', () => {
  it('SHOULD convert BRL as is, a foreign amount with the rate AND nothing without one', () => {
    expect(toBrl(1000, 'BRL', null)).toBe(1000);
    expect(toBrl(1000, 'USD', '5.00')).toBe(5000);
    expect(toBrl(1000, 'USD', null)).toBeNull();
  });

  it('SHOULD sign income as negative AND flag system rows', () => {
    expect(toDetailRow(tripRow({ type: TransactionType.INCOME, value: 300 }), 300)).toMatchObject({
      brl: -300,
      original: -300,
      system: false,
    });
    expect(toDetailRow(tripRow({ systemKey: SystemCategoryKey.TRANSFER_FEE }), 10).system).toBe(
      true,
    );
  });

  it('SHOULD skip transfer sides AND projected rows, count rows without a rate AND list the needs', () => {
    const rows = [
      tripRow({ value: 100 }),
      tripRow({ systemKey: SystemCategoryKey.TRANSFER_OUT, value: 999 }),
      tripRow({ projected: true, value: 888 }),
      tripRow({ currency: 'USD', date: '2027-03-02', value: 100 }),
      tripRow({ currency: 'EUR', date: '2027-03-02', value: 100 }),
    ];
    const rates = rateMap([{ currency: 'USD', date: '2027-03-02', rate: '5.00' }]);
    const result = detailRowsOf(rows, rates);

    expect(result.detail.map((row) => row.brl)).toEqual([100, 500]);
    expect(result.approxMissing).toBe(1);
    expect(effectiveNeeds(rows)).toEqual([
      { currency: 'USD', date: '2027-03-02' },
      { currency: 'EUR', date: '2027-03-02' },
    ]);
  });
});
