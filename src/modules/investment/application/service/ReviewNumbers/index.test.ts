import {
  allocationContext,
  allocationRow,
} from '@investment/domain/entity/mocks/allocation.fixture';
import { InvestmentAssetClass } from '@investment/domain/enum';

import { toReviewNumbers } from './index';

describe('toReviewNumbers', () => {
  it('SHOULD value each asset with the 109 rules AND split the portfolio in basis points', () => {
    const rows = [
      allocationRow('ITSA4', InvestmentAssetClass.BR_STOCK, { id: 'a' }),
      allocationRow('HGLG11', InvestmentAssetClass.BR_REIT, { id: 'b' }),
    ];
    const { assets, quotes } = toReviewNumbers(rows, allocationContext(['ITSA4', 'HGLG11']));
    const first = assets.get('a')?.snapshot;

    expect(first).toMatchObject({
      costCents: 100_000,
      currentValueCents: 105_300,
      portfolioBp: 5000,
      quantity: '100.00000000',
      resultBp: 530,
      unitPriceCents: 1053,
    });
    expect(quotes.asOf).toBeInstanceOf(Date);
    expect(quotes.stale).toBe(false);
  });

  it('SHOULD give a closed position zero value AND no share', () => {
    const closed = allocationRow('ITSA4', InvestmentAssetClass.BR_STOCK, {
      id: 'a',
      operations: [],
    });
    const { assets } = toReviewNumbers([closed], allocationContext(['ITSA4']));

    expect(assets.get('a')?.snapshot).toMatchObject({
      costCents: 0,
      currentValueCents: 0,
      portfolioBp: null,
      resultBp: null,
    });
  });
});
