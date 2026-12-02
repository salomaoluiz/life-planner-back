import { StockUnits } from '@stock/domain/entity/StockEntity';

import { limitsAfterUnitChange } from './index';

it('SHOULD keep the limits when the new unit is kilogram or liter', () => {
  const limits = { idealQuantity: 2.5, minQuantity: 0.5, quickStep: 0.25 };

  expect(limitsAfterUnitChange(limits, StockUnits.KILOGRAM)).toEqual(limits);
  expect(limitsAfterUnitChange(limits, StockUnits.LITER)).toEqual(limits);
});

it('SHOULD round decimals up to whole numbers when the new unit is unit', () => {
  expect(
    limitsAfterUnitChange(
      { idealQuantity: 2.5, minQuantity: 0.5, quickStep: 0.25 },
      StockUnits.UNIT,
    ),
  ).toEqual({ idealQuantity: 3, minQuantity: 1, quickStep: 1 });
});

it('SHOULD restore ideal above min after rounding', () => {
  expect(limitsAfterUnitChange({ idealQuantity: 1.2, minQuantity: 1.1 }, StockUnits.UNIT)).toEqual({
    idealQuantity: 3,
    minQuantity: 2,
    quickStep: undefined,
  });
});

it('SHOULD leave missing limits missing', () => {
  expect(limitsAfterUnitChange({}, StockUnits.UNIT)).toEqual({
    idealQuantity: undefined,
    minQuantity: undefined,
    quickStep: undefined,
  });
});
