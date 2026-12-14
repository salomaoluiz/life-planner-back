import { PackingQuantityMode } from '@travel/domain/enum';

// Spec 156 FR 9, 10: the effective quantity is computed on read and never stored, so it follows the trip dates.
export interface PackingQuantityFields {
  quantity: null | number;
  quantityMax: null | number;
  quantityMode: PackingQuantityMode;
}

const DAY_MS = 86_400_000;

export function effectiveQuantity(fields: PackingQuantityFields, days: number): null | number {
  if (fields.quantity === null || fields.quantityMode === PackingQuantityMode.NONE) {
    return null;
  }
  if (fields.quantityMode === PackingQuantityMode.FIXED) {
    return fields.quantity;
  }

  const total = fields.quantity * days;

  return fields.quantityMax === null ? total : Math.min(total, fields.quantityMax);
}
// `endDate - startDate + 1` on calendar dates (no time zone); never below one day.
export function tripDays(startDate: string, endDate: string): number {
  const diff = Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);

  return Math.max(1, Math.round(diff / DAY_MS) + 1);
}

function within(value: null | number, max: number): boolean {
  return value !== null && Number.isInteger(value) && value >= 1 && value <= max;
}

// FR 9: NONE has no quantity; FIXED 1-999 without a cap; PER_DAY 1-20 per day with an optional cap of 1-999.
export function isQuantityValid(fields: PackingQuantityFields): boolean {
  switch (fields.quantityMode) {
    case PackingQuantityMode.FIXED:
      return within(fields.quantity, 999) && fields.quantityMax === null;
    case PackingQuantityMode.PER_DAY:
      return (
        within(fields.quantity, 20) &&
        (fields.quantityMax === null || within(fields.quantityMax, 999))
      );
    default:
      return fields.quantity === null && fields.quantityMax === null;
  }
}
