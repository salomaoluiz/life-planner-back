import { Injectable } from '@nestjs/common';

import {
  CreateBrandApiInput,
  MergeItemsApiInput,
  SplitBrandApiInput,
  UpdateBrandApiInput,
} from '@api/stock/v1/dto/brand.dto';
import { toItemOutput } from '@api/stock/v1/stock.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { CreateBrandUseCase } from '@stock/application/use-case/CreateBrandUseCase';
import { DeleteBrandUseCase } from '@stock/application/use-case/DeleteBrandUseCase';
import { DismissGroupSuggestionUseCase } from '@stock/application/use-case/DismissGroupSuggestionUseCase';
import { GetBrandPricesUseCase } from '@stock/application/use-case/GetBrandPricesUseCase';
import { GetGroupSuggestionsUseCase } from '@stock/application/use-case/GetGroupSuggestionsUseCase';
import { MergeStockItemsUseCase } from '@stock/application/use-case/MergeStockItemsUseCase';
import { SplitStockBrandUseCase } from '@stock/application/use-case/SplitStockBrandUseCase';
import { UpdateBrandUseCase } from '@stock/application/use-case/UpdateBrandUseCase';
import { OwnerAccess } from '@stock/domain/entity/OwnerAccess';

function day(date: Date) {
  return date.toISOString().slice(0, 10);
}

// Spec 133: brands, prices per brand, group assistant, merge and split. No business rule lives here.
@Injectable()
export class StockBrandService {
  constructor(
    private readonly createBrandUseCase: CreateBrandUseCase,
    private readonly deleteBrandUseCase: DeleteBrandUseCase,
    private readonly dismissGroupSuggestionUseCase: DismissGroupSuggestionUseCase,
    private readonly getBrandPricesUseCase: GetBrandPricesUseCase,
    private readonly getGroupSuggestionsUseCase: GetGroupSuggestionsUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly mergeStockItemsUseCase: MergeStockItemsUseCase,
    private readonly splitStockBrandUseCase: SplitStockBrandUseCase,
    private readonly updateBrandUseCase: UpdateBrandUseCase,
  ) {}

  async createBrand(userId: string, itemId: string, input: CreateBrandApiInput, today?: string) {
    return toItemOutput(
      await this.createBrandUseCase.execute({
        ...input,
        accessibleOwners: await this.getAccessibleOwners(userId),
        itemId,
        today,
        userId,
      }),
    );
  }

  async deleteBrand(userId: string, itemId: string, brandId: string, today?: string) {
    return toItemOutput(
      await this.deleteBrandUseCase.execute({
        accessibleOwners: await this.getAccessibleOwners(userId),
        brandId,
        itemId,
        today,
        userId,
      }),
    );
  }

  async dismissGroup(userId: string, ownerId: string, key: string): Promise<void> {
    await this.dismissGroupSuggestionUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      key,
      ownerId,
    });
  }

  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);

    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }

  async getBrandPrices(userId: string, itemId: string, today?: string) {
    const output = await this.getBrandPricesUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      itemId,
      today,
    });
    function point(value: { date: Date; unitPriceCents: number }) {
      return {
        date: day(value.date),
        unitPriceCents: value.unitPriceCents,
      };
    }

    return {
      brands: output.brands.map((brand) => ({
        brandId: brand.brandId,
        cheapest: brand.cheapest,
        lastPurchaseDate: brand.lastPurchaseDate ? day(brand.lastPurchaseDate) : null,
        markets: brand.markets.map((market) => ({
          latest: point(market.latest),
          marketId: market.marketId,
          marketName: market.marketName,
          series: market.series.map(point),
        })),
        series: brand.series.map(point),
      })),
    };
  }

  async getGroupSuggestions(userId: string, ownerId: string) {
    const groups = await this.getGroupSuggestionsUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      ownerId,
    });

    return {
      groups: groups.map((group) => ({
        idealQuantity: group.idealQuantity ?? null,
        items: group.items.map((item) => ({
          id: item.id,
          idealQuantity: item.idealQuantity ?? null,
          minQuantity: item.minQuantity ?? null,
          name: item.name,
          quantity: item.quantity,
          unit: item.unit as never,
        })),
        key: group.key,
        minQuantity: group.minQuantity ?? null,
        suggestedName: group.suggestedName,
        sumIdealQuantity: group.sumIdealQuantity ?? null,
        sumMinQuantity: group.sumMinQuantity ?? null,
      })),
    };
  }

  async merge(userId: string, targetItemId: string, input: MergeItemsApiInput, today?: string) {
    return toItemOutput(
      await this.mergeStockItemsUseCase.execute({
        ...input,
        accessibleOwners: await this.getAccessibleOwners(userId),
        targetItemId,
        today,
        userId,
      }),
    );
  }

  async split(
    userId: string,
    itemId: string,
    brandId: string,
    input: SplitBrandApiInput,
    today?: string,
  ) {
    const result = await this.splitStockBrandUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      brandId,
      itemId,
      name: input.name,
      today,
      userId,
    });

    return { created: toItemOutput(result.created), source: toItemOutput(result.source) };
  }

  async updateBrand(
    userId: string,
    itemId: string,
    brandId: string,
    input: UpdateBrandApiInput,
    today?: string,
  ) {
    return toItemOutput(
      await this.updateBrandUseCase.execute({
        ...input,
        accessibleOwners: await this.getAccessibleOwners(userId),
        brandId,
        itemId,
        today,
        userId,
      }),
    );
  }
}
