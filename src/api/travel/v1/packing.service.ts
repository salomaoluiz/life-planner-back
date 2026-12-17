import { Injectable } from '@nestjs/common';

import {
  PackingApiType,
  PackingApplyApiType,
  PackingItemApiType,
  PackingItemOnlyApiType,
  PackingItemsWriteApiType,
  PackingItemWriteApiType,
  PackingLookupsApiType,
  PackingRenameApiType,
  PackingTemplateApiType,
  PackingTemplateReadApiType,
  PackingTemplatesApiType,
  PackingTemplateWriteApiType,
  PackingUnpackApiType,
} from '@api/travel/v1/dto/packing.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { ApplyPackingTemplatesUseCase } from '@travel/application/use-case/ApplyPackingTemplatesUseCase';
import { ClearPackingItemPackedUseCase } from '@travel/application/use-case/ClearPackingItemPackedUseCase';
import { CreatePackingItemsUseCase } from '@travel/application/use-case/CreatePackingItemsUseCase';
import { CreatePackingTemplateUseCase } from '@travel/application/use-case/CreatePackingTemplateUseCase';
import { DeletePackingItemUseCase } from '@travel/application/use-case/DeletePackingItemUseCase';
import { DeletePackingTemplateUseCase } from '@travel/application/use-case/DeletePackingTemplateUseCase';
import { GetPackingTemplateUseCase } from '@travel/application/use-case/GetPackingTemplateUseCase';
import { GetTripPackingUseCase } from '@travel/application/use-case/GetTripPackingUseCase';
import { ListPackingTemplatesUseCase } from '@travel/application/use-case/ListPackingTemplatesUseCase';
import { RenamePackingCategoryUseCase } from '@travel/application/use-case/RenamePackingCategoryUseCase';
import { SaveTripPackingAsTemplateUseCase } from '@travel/application/use-case/SaveTripPackingAsTemplateUseCase';
import { SetPackingItemPackedUseCase } from '@travel/application/use-case/SetPackingItemPackedUseCase';
import { UnpackTripItemsUseCase } from '@travel/application/use-case/UnpackTripItemsUseCase';
import { UpdatePackingItemUseCase } from '@travel/application/use-case/UpdatePackingItemUseCase';
import { UpdatePackingTemplateUseCase } from '@travel/application/use-case/UpdatePackingTemplateUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripPackingItemEntity } from '@travel/domain/entity/TripPackingItemEntity';
import { TripPackingTemplateEntity } from '@travel/domain/entity/TripPackingTemplateEntity';
import { effectiveQuantity, tripDays } from '@travel/domain/service/PackingQuantity';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

type Body = Record<string, unknown>;

function toItemOutput(item: TripPackingItemEntity, days: number): PackingItemApiType {
  const effective = effectiveQuantity(item, days);

  return {
    category: item.category,
    categoryKey: item.categoryKey,
    ...(effective === null ? {} : { effectiveQuantity: effective }),
    id: item.id,
    name: item.name,
    ...(item.notes ? { notes: item.notes } : {}),
    ...(item.packedAt ? { packedAt: item.packedAt.toISOString() } : {}),
    ...(item.packedBy ? { packedBy: item.packedBy } : {}),
    ...(item.quantity === null ? {} : { quantity: item.quantity }),
    ...(item.quantityMax === null ? {} : { quantityMax: item.quantityMax }),
    quantityMode: item.quantityMode,
    ...(item.toBuy ? { toBuy: true } : {}),
    ...(item.travelerId ? { travelerId: item.travelerId } : {}),
  };
}
function toTemplateOutput(template: TripPackingTemplateEntity): PackingTemplateApiType {
  return {
    id: template.id,
    items: template.items.map((item) => ({
      category: item.category,
      name: item.name,
      ...(item.notes ? { notes: item.notes } : {}),
      perTraveler: item.perTraveler,
      ...(item.quantity === null ? {} : { quantity: item.quantity }),
      ...(item.quantityMax === null ? {} : { quantityMax: item.quantityMax }),
      quantityMode: item.quantityMode,
    })),
    name: template.name,
    ownerId: template.ownerId,
    ownerType: template.owner,
  };
}

// Spec 156: the API resolves the caller, the owners they read, the names of travelers and users and the response
// shapes; the rules live in the use cases.
@Injectable()
export class PackingService {
  constructor(
    private readonly getTripPackingUseCase: GetTripPackingUseCase,
    private readonly createPackingItemsUseCase: CreatePackingItemsUseCase,
    private readonly updatePackingItemUseCase: UpdatePackingItemUseCase,
    private readonly deletePackingItemUseCase: DeletePackingItemUseCase,
    private readonly setPackingItemPackedUseCase: SetPackingItemPackedUseCase,
    private readonly clearPackingItemPackedUseCase: ClearPackingItemPackedUseCase,
    private readonly unpackTripItemsUseCase: UnpackTripItemsUseCase,
    private readonly renamePackingCategoryUseCase: RenamePackingCategoryUseCase,
    private readonly applyPackingTemplatesUseCase: ApplyPackingTemplatesUseCase,
    private readonly saveTripPackingAsTemplateUseCase: SaveTripPackingAsTemplateUseCase,
    private readonly listPackingTemplatesUseCase: ListPackingTemplatesUseCase,
    private readonly getPackingTemplateUseCase: GetPackingTemplateUseCase,
    private readonly createPackingTemplateUseCase: CreatePackingTemplateUseCase,
    private readonly updatePackingTemplateUseCase: UpdatePackingTemplateUseCase,
    private readonly deletePackingTemplateUseCase: DeletePackingTemplateUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  async apply(userId: string, tripId: string, body: Body): Promise<PackingApplyApiType> {
    const result = await this.applyPackingTemplatesUseCase.execute({
      ...(body as { locale?: 'en-US' | 'pt-BR'; templates: never }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });
    const days = this.days(result.trip);

    return {
      created: result.created,
      items: result.items.map((item) => toItemOutput(item, days)),
      lookups: await this.lookups(userId, result.trip, result.items),
      skipped: result.skipped,
    };
  }

  async clearPacked(userId: string, id: string): Promise<PackingItemOnlyApiType> {
    const { item, trip } = await this.clearPackingItemPackedUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      userId,
    });

    return { item: toItemOutput(item, this.days(trip)) };
  }

  async createItems(userId: string, tripId: string, body: Body): Promise<PackingItemsWriteApiType> {
    const { items, trip } = await this.createPackingItemsUseCase.execute({
      ...(body as { category: string; name: string }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });
    const days = this.days(trip);

    return {
      items: items.map((item) => toItemOutput(item, days)),
      lookups: await this.lookups(userId, trip, items),
    };
  }

  async createTemplate(userId: string, body: Body): Promise<PackingTemplateWriteApiType> {
    const template = await this.createPackingTemplateUseCase.execute({
      ...(body as { items: never; name: string; ownerId: string; ownerType: OwnerType }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      userId,
    });

    return { template: toTemplateOutput(template) };
  }

  private days(trip: TripEntity): number {
    const planned = requirePlanned(trip);

    return tripDays(planned.startDate, planned.endDate);
  }

  async deleteItem(userId: string, id: string): Promise<void> {
    await this.deletePackingItemUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      userId,
    });
  }

  async deleteTemplate(userId: string, id: string): Promise<void> {
    await this.deletePackingTemplateUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async get(userId: string, tripId: string, summary?: boolean): Promise<PackingApiType> {
    const result = await this.getTripPackingUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      summary,
      tripId,
    });

    return {
      canWrite: result.canWrite,
      categories: result.categories.map((category) => ({
        key: category.key,
        name: category.name,
        packed: category.packed,
        ...(category.preset ? { preset: category.preset } : {}),
        total: category.total,
      })),
      counts: result.counts,
      ...(summary
        ? {}
        : {
            items: result.items.map((item) => toItemOutput(item, result.tripDays)),
            lookups: await this.lookups(userId, result.trip, result.items),
          }),
      tripDays: result.tripDays,
    };
  }

  async getTemplate(userId: string, id: string): Promise<PackingTemplateReadApiType> {
    const { canWrite, template } = await this.getPackingTemplateUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    return { canWrite, template: toTemplateOutput(template) };
  }

  async listTemplates(
    userId: string,
    locale?: 'en-US' | 'pt-BR',
  ): Promise<PackingTemplatesApiType> {
    const result = await this.listPackingTemplatesUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      locale,
    });

    return {
      items: result.items.map((item) => ({
        canWrite: item.canWrite,
        categoryCount: item.categoryCount,
        id: item.id,
        itemCount: item.itemCount,
        name: item.name,
        ownerId: item.ownerId,
        ownerType: item.owner,
      })),
      presets: result.presets.map((preset) => ({
        items: preset.items.map((item) => ({
          category: item.category,
          name: item.name,
          ...(item.quantity === undefined ? {} : { quantity: item.quantity }),
          ...(item.quantityMax === undefined ? {} : { quantityMax: item.quantityMax }),
          quantityMode: item.quantityMode,
        })),
        key: preset.key,
        name: preset.name,
      })),
    };
  }

  async renameCategory(userId: string, tripId: string, body: Body): Promise<PackingRenameApiType> {
    const result = await this.renamePackingCategoryUseCase.execute({
      ...(body as { from: string; to: string }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
    });

    return { itemIds: result.ids, updated: result.updated };
  }

  async saveAsTemplate(
    userId: string,
    tripId: string,
    body: Body,
  ): Promise<PackingTemplateWriteApiType> {
    const template = await this.saveTripPackingAsTemplateUseCase.execute({
      ...(body as { name: string; ownerId: string; ownerType: OwnerType }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });

    return { template: toTemplateOutput(template) };
  }

  async setPacked(userId: string, id: string): Promise<PackingItemOnlyApiType> {
    const { item, trip } = await this.setPackingItemPackedUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      userId,
    });

    return { item: toItemOutput(item, this.days(trip)) };
  }

  async unpack(userId: string, tripId: string, body: Body): Promise<PackingUnpackApiType> {
    return this.unpackTripItemsUseCase.execute({
      ...(body as { scope: 'ALL' | 'SHARED' | 'TRAVELER' }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
    });
  }

  async updateItem(userId: string, id: string, body: Body): Promise<PackingItemWriteApiType> {
    const { item, trip } = await this.updatePackingItemUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    return {
      item: toItemOutput(item, this.days(trip)),
      lookups: await this.lookups(userId, trip, [item]),
    };
  }

  async updateTemplate(
    userId: string,
    id: string,
    body: Body,
  ): Promise<PackingTemplateWriteApiType> {
    const template = await this.updatePackingTemplateUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    return { template: toTemplateOutput(template) };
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

  // The travelers of the trip (`isMe` for the caller) and the names of the users who packed an item (ONE users read).
  private async lookups(
    userId: string,
    trip: TripEntity,
    items: { packedBy: null | string }[],
  ): Promise<PackingLookupsApiType> {
    const members = new Map(
      trip.travelers.flatMap((traveler) =>
        traveler.userId ? [[traveler.userId, traveler.name] as const] : [],
      ),
    );
    const unknown = [
      ...new Set(
        items.flatMap((item) =>
          item.packedBy && !members.has(item.packedBy) ? [item.packedBy] : [],
        ),
      ),
    ];
    const found = await this.findUsersByIdsUseCase.execute({ ids: unknown });

    return {
      travelers: trip.travelers.map((traveler) => ({
        id: traveler.id,
        isMe: traveler.userId === userId,
        kind: traveler.kind,
        name: traveler.name,
      })),
      users: [
        ...[...members.entries()].map(([id, name]) => ({ id, name })),
        ...found.map((user) => ({ id: user.id, name: user.name })),
      ],
    };
  }
}
