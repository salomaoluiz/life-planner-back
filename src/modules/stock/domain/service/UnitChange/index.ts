import { StockUnits } from '@stock/domain/entity/StockEntity';

export interface ItemLimits {
  idealQuantity?: number;
  minQuantity?: number;
  quickStep?: number;
}

// Spec 137 FR 13: the limits stay when they fit the new unit; a switch to `unit` rounds decimals up to whole
// numbers (quickStep at least 1) and restores ideal > min.
export function limitsAfterUnitChange(limits: ItemLimits, unit: StockUnits): ItemLimits {
  if (unit !== StockUnits.UNIT) {
    return limits;
  }

  const minQuantity = limits.minQuantity === undefined ? undefined : Math.ceil(limits.minQuantity);
  let idealQuantity =
    limits.idealQuantity === undefined ? undefined : Math.ceil(limits.idealQuantity);
  const quickStep =
    limits.quickStep === undefined ? undefined : Math.max(1, Math.ceil(limits.quickStep));

  if (idealQuantity !== undefined && minQuantity !== undefined && idealQuantity <= minQuantity) {
    idealQuantity = minQuantity + 1;
  }

  return { idealQuantity, minQuantity, quickStep };
}
