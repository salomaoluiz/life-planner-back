import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';
import { GetBrandPricesInput, GetBrandPricesSchema } from '@stock/application/dto/Brand';
import { loadItemFor } from '@stock/application/service/BrandAccess';
import { todayUtc } from '@stock/application/service/StockView';
import { IStockBrandRepository, IStockRepository } from '@stock/domain/repository';
import {
  CHEAPEST_WINDOW_DAYS,
  pickBrandPrices,
  PricePoint,
} from '@stock/domain/service/BrandPrices';
import { activeBrands } from '@stock/domain/service/BrandRules';

export const PRICE_CHART_MONTHS = 6;

export interface BrandMarketPrices {
  latest: PricePoint;
  marketId: string;
  marketName: string;
  series: { date: Date; unitPriceCents: number }[];
}
export interface BrandPricesOutput {
  brands: {
    brandId: string;
    cheapest: boolean;
    lastPurchaseDate?: Date;
    // At most 3 markets, the most recent first.
    markets: BrandMarketPrices[];
    series: { date: Date; unitPriceCents: number }[];
  }[];
}

// Spec 133 FR 26: per active brand its last price in up to 3 markets, the "Mais barata" flag and the series of the
// last 6 months (one point per purchase). Two reads whatever the item.
export class GetBrandPricesUseCase implements UseCaseWithParams<
  GetBrandPricesInput,
  BrandPricesOutput
> {
  constructor(
    @Inject('IStockRepository') private readonly stockRepository: IStockRepository,
    @Inject('IStockBrandRepository') private readonly brandRepository: IStockBrandRepository,
  ) {}

  async execute(params: GetBrandPricesInput): Promise<BrandPricesOutput> {
    const input = validate(GetBrandPricesSchema, params);
    const item = await loadItemFor(
      this.stockRepository,
      input.accessibleOwners,
      input.itemId,
      false,
    );
    const today = input.today ?? todayUtc();
    const since = new Date(today);

    since.setUTCMonth(since.getUTCMonth() - PRICE_CHART_MONTHS);

    const [points, lastDates] = await Promise.all([
      this.brandRepository.findPricePoints([item.id], since),
      this.brandRepository.findLastPurchaseDates(item.id),
    ]);
    const brands = activeBrands(item.brands);
    const cheapestId = pickBrandPrices(
      points.filter(
        (point) => today.getTime() - point.date.getTime() <= CHEAPEST_WINDOW_DAYS * 86_400_000,
      ),
      brands,
      today,
    ).find((hint) => hint.cheapest)?.brandId;

    return {
      brands: brands.map((brand) => {
        const own = points.filter((point) => point.brandId === brand.id);
        const markets = [...new Set(own.map((point) => point.marketId))]
          .map((marketId) => {
            const series = own.filter((point) => point.marketId === marketId);
            const latest = series[series.length - 1];

            return {
              latest,
              marketId,
              marketName: latest.marketName,
              series: series.map(({ date, unitPriceCents }) => ({ date, unitPriceCents })),
            };
          })
          .sort((a, b) => b.latest.date.getTime() - a.latest.date.getTime())
          .slice(0, 3);

        return {
          brandId: brand.id,
          cheapest: brand.id === cheapestId,
          lastPurchaseDate: lastDates.get(brand.id),
          markets,
          series: own.map(({ date, unitPriceCents }) => ({ date, unitPriceCents })),
        };
      }),
    };
  }
}
