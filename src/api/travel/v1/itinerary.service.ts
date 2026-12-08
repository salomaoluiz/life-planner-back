import { BadRequestException, Injectable } from '@nestjs/common';

import {
  DayApiType,
  DayOrderApiType,
  ItemMoveApiType,
  ItemWriteApiType,
  ItineraryApiType,
} from '@api/travel/v1/dto/itinerary.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { CreateItineraryItemUseCase } from '@travel/application/use-case/CreateItineraryItemUseCase';
import { DeleteItineraryItemUseCase } from '@travel/application/use-case/DeleteItineraryItemUseCase';
import { GetTripItineraryUseCase } from '@travel/application/use-case/GetTripItineraryUseCase';
import { ReorderItineraryDayUseCase } from '@travel/application/use-case/ReorderItineraryDayUseCase';
import { SetItineraryDayUseCase } from '@travel/application/use-case/SetItineraryDayUseCase';
import { UpdateItineraryItemUseCase } from '@travel/application/use-case/UpdateItineraryItemUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripItineraryItemEntity } from '@travel/domain/entity/TripItineraryItemEntity';
import { TripPlaceCategoryEntity } from '@travel/domain/entity/TripPlaceCategoryEntity';
import { TripPlaceEntity } from '@travel/domain/entity/TripPlaceEntity';

type Body = Record<string, unknown>;

function toDay(day: {
  date: string;
  destinationId: null | string;
  items: TripItineraryItemEntity[];
  number: number;
  title: null | string;
}) {
  return {
    date: day.date,
    ...(day.destinationId ? { destinationId: day.destinationId } : {}),
    items: day.items.map(toItem),
    number: day.number,
    ...(day.title ? { title: day.title } : {}),
  };
}
function toItem(item: TripItineraryItemEntity) {
  return {
    ...(item.endTime ? { endTime: item.endTime } : {}),
    id: item.id,
    kind: item.kind,
    ...(item.notes ? { notes: item.notes } : {}),
    ...(item.placeId ? { placeId: item.placeId } : {}),
    ...(item.startTime ? { startTime: item.startTime } : {}),
    ...(item.title ? { title: item.title } : {}),
  };
}
function toLookups(places: TripPlaceEntity[], categories: TripPlaceCategoryEntity[]) {
  return {
    categories: categories.map((category) => ({
      color: category.color,
      icon: category.icon,
      id: category.id,
      name: category.name,
    })),
    places: places.map((place) => ({
      ...(place.address ? { address: place.address } : {}),
      ...(place.categoryId ? { categoryId: place.categoryId } : {}),
      ...(place.destinationId ? { destinationId: place.destinationId } : {}),
      id: place.id,
      ...(place.mapsUrl ? { mapsUrl: place.mapsUrl } : {}),
      name: place.name,
      ...(place.openingHours ? { openingHours: place.openingHours } : {}),
      priority: place.priority,
      ...(place.visit ? { visit: { visitedOn: place.visit.visitedOn } } : {}),
    })),
  };
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// Spec 150: the API resolves who the caller is and which owners they read; the rules live in the use cases.
@Injectable()
export class ItineraryService {
  constructor(
    private readonly getTripItineraryUseCase: GetTripItineraryUseCase,
    private readonly createItineraryItemUseCase: CreateItineraryItemUseCase,
    private readonly updateItineraryItemUseCase: UpdateItineraryItemUseCase,
    private readonly deleteItineraryItemUseCase: DeleteItineraryItemUseCase,
    private readonly reorderItineraryDayUseCase: ReorderItineraryDayUseCase,
    private readonly setItineraryDayUseCase: SetItineraryDayUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  async createItem(userId: string, tripId: string, body: Body): Promise<ItemWriteApiType> {
    const { day, item } = await this.createItineraryItemUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    } as never);

    return { day, item: toItem(item) };
  }

  async deleteItem(userId: string, id: string): Promise<void> {
    await this.deleteItineraryItemUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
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

  async getItinerary(
    userId: string,
    id: string,
    summary: boolean,
    today = utcToday(),
  ): Promise<ItineraryApiType> {
    const result = await this.getTripItineraryUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      summary,
      today,
    });
    const lookups = toLookups(result.places, result.categories);

    if (result.summary) {
      return {
        canWrite: result.canWrite,
        counts: result.counts,
        dayCounts: result.dayCounts,
        lookups,
        preview: result.preview.map(toDay),
        ...(result.tomorrowFirst
          ? {
              tomorrowFirst: {
                name: result.tomorrowFirst.name,
                ...(result.tomorrowFirst.startTime
                  ? { startTime: result.tomorrowFirst.startTime }
                  : {}),
              },
            }
          : {}),
      };
    }

    return {
      canWrite: result.canWrite,
      counts: result.counts,
      days: result.days.map(toDay),
      lookups,
      outside: result.outside.map((group) => ({
        date: group.date,
        items: group.items.map(toItem),
      })),
      toSchedule: result.toSchedule,
    };
  }

  async reorderDay(
    userId: string,
    tripId: string,
    date: string,
    body: Body,
  ): Promise<DayOrderApiType> {
    return this.reorderItineraryDayUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      date,
      itemIds: body.itemIds as string[],
      tripId,
    });
  }

  async setDay(userId: string, tripId: string, date: string, body: Body): Promise<DayApiType> {
    const day = await this.setItineraryDayUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      date,
      destinationId: (body.destinationId ?? null) as null | string,
      title: (body.title ?? null) as null | string,
      tripId,
    });

    return day
      ? {
          day: {
            date: day.date,
            ...(day.destinationId ? { destinationId: day.destinationId } : {}),
            id: day.id,
            ...(day.title ? { title: day.title } : {}),
          },
        }
      : {};
  }

  async updateItem(userId: string, id: string, body: Body): Promise<ItemMoveApiType> {
    if ('kind' in body) {
      throw new BadRequestException('The kind of an item cannot change');
    }

    const { days, item } = await this.updateItineraryItemUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    } as never);

    return { days, item: toItem(item) };
  }
}
