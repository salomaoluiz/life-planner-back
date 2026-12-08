import { Injectable } from '@nestjs/common';

import {
  CategoriesApiType,
  CategoryItemApiType,
  PlaceApiType,
  PlaceItemApiType,
  PlacesApiType,
  PlaceWriteApiType,
  VisitedApiType,
} from '@api/travel/v1/dto/place.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetCategoryIconsUseCase } from '@finance/application/use-case/GetCategoryIconsUseCase';
import { minorUnitFactor } from '@finance/domain/service/CurrencyMinorUnits';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ClearPlaceVisitedUseCase } from '@travel/application/use-case/ClearPlaceVisitedUseCase';
import { CreatePlaceCategoryUseCase } from '@travel/application/use-case/CreatePlaceCategoryUseCase';
import { CreateTripPlaceUseCase } from '@travel/application/use-case/CreateTripPlaceUseCase';
import { DeletePlaceCategoryUseCase } from '@travel/application/use-case/DeletePlaceCategoryUseCase';
import { DeleteTripPlaceUseCase } from '@travel/application/use-case/DeleteTripPlaceUseCase';
import { ListPlaceCategoriesUseCase } from '@travel/application/use-case/ListPlaceCategoriesUseCase';
import { ListTripPlacesUseCase } from '@travel/application/use-case/ListTripPlacesUseCase';
import { ListVisitedPlacesUseCase } from '@travel/application/use-case/ListVisitedPlacesUseCase';
import { SetPlaceVisitedUseCase } from '@travel/application/use-case/SetPlaceVisitedUseCase';
import { UpdatePlaceCategoryUseCase } from '@travel/application/use-case/UpdatePlaceCategoryUseCase';
import { UpdateTripPlaceUseCase } from '@travel/application/use-case/UpdateTripPlaceUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import {
  TripPlaceCategoryEntity,
  TripPlaceCategoryWithCount,
} from '@travel/domain/entity/TripPlaceCategoryEntity';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';
import { presetLanguage } from '@travel/domain/service/PlaceCategoryPresets';

type Body = Record<string, unknown>;

function toCategoryOutput(
  category: ({ placeCount?: number } & TripPlaceCategoryEntity) | TripPlaceCategoryWithCount,
) {
  return {
    archived: category.archived,
    color: category.color,
    icon: category.icon,
    id: category.id,
    name: category.name,
    placeCount: category.placeCount ?? 0,
    ...(category.suggestionKey ? { suggestionKey: category.suggestionKey } : {}),
  };
}
function toLookups(categories: TripPlaceCategoryEntity[]) {
  return {
    categories: categories.map((category) => ({
      archived: category.archived,
      color: category.color,
      icon: category.icon,
      id: category.id,
      name: category.name,
    })),
  };
}
function toPlaceOutput(place: TripPlaceEntity, scheduled?: string[]): PlaceApiType {
  return {
    ...(place.address ? { address: place.address } : {}),
    ...(place.categoryId ? { categoryId: place.categoryId } : {}),
    ...(place.cost ? { cost: place.cost } : {}),
    ...(place.destinationId ? { destinationId: place.destinationId } : {}),
    id: place.id,
    ...(place.mapsUrl ? { mapsUrl: place.mapsUrl } : {}),
    name: place.name,
    ...(place.notes ? { notes: place.notes } : {}),
    ...(place.openingHours ? { openingHours: place.openingHours } : {}),
    priority: place.priority,
    ...(scheduled ? { scheduledOn: scheduled } : {}),
    ...(place.visit ? { visit: toVisitOutput(place.visit) } : {}),
  };
}
function toVisitOutput(visit: {
  rating: null | number;
  recommend: boolean | null;
  visitedOn: string;
}) {
  return {
    ...(visit.rating === null ? {} : { rating: visit.rating }),
    ...(visit.recommend === null ? {} : { recommend: visit.recommend }),
    visitedOn: visit.visitedOn,
  };
}
// The app has no `Accept-Language` of its own on native, so it may send the language it shows in the body.
function bodyLanguage(body: Body): string | undefined {
  return typeof body.language === 'string' ? body.language : undefined;
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// Spec 149: the API resolves who the caller is, which owners they read, the icon catalog, the language and the rates;
// the rules live in the use cases.
@Injectable()
export class PlaceService {
  constructor(
    private readonly listTripPlacesUseCase: ListTripPlacesUseCase,
    private readonly createTripPlaceUseCase: CreateTripPlaceUseCase,
    private readonly updateTripPlaceUseCase: UpdateTripPlaceUseCase,
    private readonly deleteTripPlaceUseCase: DeleteTripPlaceUseCase,
    private readonly setPlaceVisitedUseCase: SetPlaceVisitedUseCase,
    private readonly clearPlaceVisitedUseCase: ClearPlaceVisitedUseCase,
    private readonly listVisitedPlacesUseCase: ListVisitedPlacesUseCase,
    private readonly listPlaceCategoriesUseCase: ListPlaceCategoriesUseCase,
    private readonly createPlaceCategoryUseCase: CreatePlaceCategoryUseCase,
    private readonly updatePlaceCategoryUseCase: UpdatePlaceCategoryUseCase,
    private readonly deletePlaceCategoryUseCase: DeletePlaceCategoryUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getCategoryIconsUseCase: GetCategoryIconsUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  async clearVisit(userId: string, id: string): Promise<PlaceItemApiType> {
    const place = await this.clearPlaceVisitedUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    return { item: toPlaceOutput(place) };
  }

  async createCategory(userId: string, body: Body): Promise<CategoryItemApiType> {
    const category = await this.createPlaceCategoryUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      iconCatalog: await this.iconCatalog(),
    } as never);

    return { item: toCategoryOutput(category) };
  }

  async createPlace(
    userId: string,
    tripId: string,
    body: Body,
    languageHeader?: string,
  ): Promise<PlaceWriteApiType> {
    const { category, place } = await this.createTripPlaceUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      language: presetLanguage(bodyLanguage(body) ?? languageHeader),
      tripId,
      userId,
    } as never);

    return { item: toPlaceOutput(place), lookups: toLookups(category ? [category] : []) };
  }

  async deleteCategory(userId: string, id: string): Promise<void> {
    await this.deletePlaceCategoryUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async deletePlace(userId: string, id: string): Promise<void> {
    await this.deleteTripPlaceUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async listCategories(
    userId: string,
    query: { ownerId: string; ownerType: OwnerType },
    languageHeader?: string,
  ): Promise<CategoriesApiType> {
    const result = await this.listPlaceCategoriesUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      language: presetLanguage(languageHeader),
      ownerId: query.ownerId,
      ownerType: query.ownerType,
    });

    return {
      items: result.items.map(toCategoryOutput),
      readOnly: result.readOnly,
      suggestions: result.suggestions,
    };
  }

  async listPlaces(
    userId: string,
    id: string,
    summary: boolean,
    today = utcToday(),
  ): Promise<PlacesApiType> {
    const result = await this.listTripPlacesUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      minorFactor: minorUnitFactor,
      // FR 18: the stored rate of today (or the latest inside the window); a missing rate goes to `missing`.
      resolveRates: async (currencies) =>
        (
          await this.getFxRatesOnOrBeforeUseCase.execute({
            needs: currencies.map((currency) => ({ currency, date: today })),
          })
        ).map((item) => ({ currency: item.currency, rate: item.rate })),
      summary,
    });

    return {
      canWrite: result.canWrite,
      counts: result.counts,
      ...(result.estimate ? { estimate: result.estimate } : {}),
      items: result.items.map((place) =>
        toPlaceOutput(place, summary ? undefined : (result.scheduledOn[place.id] ?? [])),
      ),
      lookups: toLookups(result.categories),
    };
  }

  async listVisited(
    userId: string,
    query: {
      categoryKey?: string;
      cursor?: string;
      minRating?: number;
      q?: string;
      recommended?: boolean;
    },
  ): Promise<VisitedApiType> {
    const result = await this.listVisitedPlacesUseCase.execute({
      ...query,
      accessibleOwners: await this.getAccessibleOwners(userId),
    });

    return {
      items: result.items.map((place) => ({
        ...(place.categoryId ? { categoryId: place.categoryId } : {}),
        countryCode: place.countryCode,
        destinationName: place.destinationName,
        id: place.id,
        ...(place.mapsUrl ? { mapsUrl: place.mapsUrl } : {}),
        name: place.name,
        ...(place.notes ? { notes: place.notes } : {}),
        tripId: place.tripId,
        tripName: place.tripName,
        visit: toVisitOutput(place.visit as NonNullable<typeof place.visit>),
      })),
      lookups: toLookups(result.categories),
      nextCursor: result.nextCursor,
    };
  }

  async setVisit(userId: string, id: string, body: Body): Promise<PlaceItemApiType> {
    const place = await this.setPlaceVisitedUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    } as never);

    return { item: toPlaceOutput(place) };
  }

  async updateCategory(userId: string, id: string, body: Body): Promise<CategoryItemApiType> {
    const category = await this.updatePlaceCategoryUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      iconCatalog: typeof body.icon === 'string' ? await this.iconCatalog() : undefined,
      id,
    } as never);

    return { item: toCategoryOutput(category) };
  }

  async updatePlace(
    userId: string,
    id: string,
    body: Body,
    languageHeader?: string,
  ): Promise<PlaceWriteApiType> {
    const { category, place } = await this.updateTripPlaceUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      language: presetLanguage(bodyLanguage(body) ?? languageHeader),
    } as never);

    return { item: toPlaceOutput(place), lookups: toLookups(category ? [category] : []) };
  }

  // Resolved on every request: the caller plus every family they own or joined (archived ones included).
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

  private async iconCatalog(): Promise<string[]> {
    return (await this.getCategoryIconsUseCase.execute({})).map((entry) => entry.name);
  }
}
