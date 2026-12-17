import { TripEstimateMode } from '@travel/domain/enum';

// Spec 164 FR 6: the derived values of an idea or a planned trip that came from one. BRL cents in, half-up cents out.
export interface TripEstimate {
  amount: number;
  mode: TripEstimateMode;
  perDay?: number;
  perPerson: number;
  total: number;
}

// Half-up division of two non-negative integers (no floating point).
export function halfUpDivide(numerator: number, divisor: number): number {
  if (divisor <= 0) {
    return 0;
  }

  return Math.floor((2 * numerator + divisor) / (2 * divisor));
}
export function tripEstimate(input: {
  amount: null | number;
  durationDays?: null | number;
  mode: null | TripEstimateMode;
  travelerCount: number;
}): null | TripEstimate {
  const { amount, durationDays, mode, travelerCount } = input;

  if (amount === null || mode === null) {
    return null;
  }

  const count = Math.max(travelerCount, 1);
  const total = mode === TripEstimateMode.PER_PERSON ? amount * count : amount;
  const perPerson = halfUpDivide(total, count);
  const days = durationDays ?? undefined;

  return {
    amount,
    mode,
    ...(days && days > 0 ? { perDay: halfUpDivide(total, days) } : {}),
    perPerson,
    total,
  };
}

// Spec 164 FR 9: the ordering key of the Ideas tab (year alone sorts after the months of that year).
export function whenSortKey(whenYear: null | number, whenMonth: null | number): null | number {
  if (whenYear === null) {
    return null;
  }

  return whenYear * 100 + (whenMonth ?? 13);
}
