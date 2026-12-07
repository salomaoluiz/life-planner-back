import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { TripPlacePriority } from '@travel/domain/enum';

export interface PlaceEstimateRate {
  currency: string;
  rate: string;
}
export interface PlaceEstimateResult {
  brl: number;
  missing: { amount: number; currency: string }[];
  stillToVisit: boolean;
}

// Spec 149 FR 18: Must see + Want to go, per person. When any place is visited only the ones not visited count.
// Foreign costs convert to BRL cents by the rate (half up); a currency with no rate is listed apart.
export function estimatePlaces(
  places: TripPlaceEntity[],
  rates: PlaceEstimateRate[],
  minorFactor: (currency: string) => number,
): null | PlaceEstimateResult {
  const stillToVisit = places.some((place) => place.visit !== null);
  const counted = places.filter(
    (place) =>
      place.cost !== null &&
      place.priority !== TripPlacePriority.MAYBE &&
      !(stillToVisit && place.visit !== null),
  );

  if (counted.length === 0) {
    return null;
  }

  let brl = 0;
  const missing = new Map<string, number>();

  for (const place of counted) {
    const cost = place.cost as { amount: number; currency: string };

    if (cost.currency === 'BRL') {
      brl += cost.amount;
      continue;
    }

    const rate = rates.find((item) => item.currency === cost.currency);

    if (rate) {
      brl += Math.round((cost.amount * 100 * Number(rate.rate)) / minorFactor(cost.currency));
    } else {
      missing.set(cost.currency, (missing.get(cost.currency) ?? 0) + cost.amount);
    }
  }

  return {
    brl,
    missing: [...missing.entries()].map(([currency, amount]) => ({ amount, currency })),
    stillToVisit,
  };
}
