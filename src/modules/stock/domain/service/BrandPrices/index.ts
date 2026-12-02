import BrandEntity from '@stock/domain/entity/BrandEntity';
import { activeBrands, brandLabel } from '@stock/domain/service/BrandRules';

export const CHEAPEST_WINDOW_DAYS = 90;

export interface BrandPriceHint {
  brandId: string;
  cheapest: boolean;
  date: Date;
  label: string;
  marketId: string;
  marketName: string;
  unitPriceCents: number;
}
export interface PricePoint {
  brandId: string;
  date: Date;
  marketId: string;
  marketName: string;
  unitPriceCents: number;
}

const DAY_MS = 86_400_000;

function newest(points: PricePoint[]): PricePoint | undefined {
  return [...points].sort((a, b) => b.date.getTime() - a.date.getTime())[0];
}

// Spec 133 FR 16: per active brand, the latest price in the given market (else overall); `cheapest` marks the lowest
// price per item unit among the prices of the last 90 days.
export interface UnitPriceEstimate {
  // HISTORY: a price paid for a brand; MANUAL: the estimate typed on the brand.
  source: 'HISTORY' | 'MANUAL';
  unitPriceCents: number;
}

export function pickBrandPrices(
  points: PricePoint[],
  brands: BrandEntity[],
  today: Date,
  marketId?: string,
): BrandPriceHint[] {
  const hints: BrandPriceHint[] = [];

  for (const brand of activeBrands(brands)) {
    const own = points.filter((point) => point.brandId === brand.id);
    const point = newest(own.filter((candidate) => candidate.marketId === marketId)) ?? newest(own);

    if (point) {
      hints.push({
        brandId: brand.id,
        cheapest: false,
        date: point.date,
        label: brandLabel(brand),
        marketId: point.marketId,
        marketName: point.marketName,
        unitPriceCents: point.unitPriceCents,
      });
    }
  }

  const since = today.getTime() - CHEAPEST_WINDOW_DAYS * DAY_MS;
  const [lowest] = hints
    .filter((hint) => hint.date.getTime() >= since)
    .sort((a, b) => a.unitPriceCents - b.unitPriceCents || a.brandId.localeCompare(b.brandId));

  return hints.map((hint) => ({ ...hint, cheapest: hint === lowest }));
}

// FR 17: the price of the brand bought last (its latest price, else its typed estimate); else the cheapest brand
// that has a price; else none.
export function estimateUnitPrice(
  lastEntryBrandId: string | undefined,
  hints: BrandPriceHint[],
  brands: BrandEntity[],
): undefined | UnitPriceEstimate {
  if (lastEntryBrandId) {
    const paid = hints.find((hint) => hint.brandId === lastEntryBrandId)?.unitPriceCents;
    const typed = brands.find((brand) => brand.id === lastEntryBrandId)?.estimatedUnitPriceCents;

    if (paid !== undefined) {
      return { source: 'HISTORY', unitPriceCents: paid };
    }

    if (typed !== undefined) {
      return { source: 'MANUAL', unitPriceCents: typed };
    }
  }

  const candidates: UnitPriceEstimate[] = [
    ...hints.map((hint) => ({ source: 'HISTORY' as const, unitPriceCents: hint.unitPriceCents })),
    ...activeBrands(brands).flatMap((brand) =>
      brand.estimatedUnitPriceCents === undefined
        ? []
        : [{ source: 'MANUAL' as const, unitPriceCents: brand.estimatedUnitPriceCents }],
    ),
  ];

  return candidates.sort((a, b) => a.unitPriceCents - b.unitPriceCents)[0];
}
