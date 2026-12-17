import { Injectable } from '@nestjs/common';

import {
  ApplyApiType,
  ChecklistApiType,
  ChecklistItemApiType,
  ChecklistLookupsApiType,
  ItemOnlyApiType,
  ItemsWriteApiType,
  ItemWriteApiType,
  TemplateApiType,
  TemplateReadApiType,
  TemplatesApiType,
  TemplateWriteApiType,
} from '@api/travel/v1/dto/checklist.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ApplyChecklistTemplatesUseCase } from '@travel/application/use-case/ApplyChecklistTemplatesUseCase';
import { ClearChecklistItemDoneUseCase } from '@travel/application/use-case/ClearChecklistItemDoneUseCase';
import { CreateChecklistItemsUseCase } from '@travel/application/use-case/CreateChecklistItemsUseCase';
import { CreateChecklistTemplateUseCase } from '@travel/application/use-case/CreateChecklistTemplateUseCase';
import { DeleteChecklistItemUseCase } from '@travel/application/use-case/DeleteChecklistItemUseCase';
import { DeleteChecklistTemplateUseCase } from '@travel/application/use-case/DeleteChecklistTemplateUseCase';
import { GetChecklistTemplateUseCase } from '@travel/application/use-case/GetChecklistTemplateUseCase';
import { GetTripChecklistUseCase } from '@travel/application/use-case/GetTripChecklistUseCase';
import { ListChecklistTemplatesUseCase } from '@travel/application/use-case/ListChecklistTemplatesUseCase';
import { SaveTripChecklistAsTemplateUseCase } from '@travel/application/use-case/SaveTripChecklistAsTemplateUseCase';
import { SetChecklistItemDoneUseCase } from '@travel/application/use-case/SetChecklistItemDoneUseCase';
import { UpdateChecklistItemUseCase } from '@travel/application/use-case/UpdateChecklistItemUseCase';
import { UpdateChecklistTemplateUseCase } from '@travel/application/use-case/UpdateChecklistTemplateUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripChecklistItemEntity } from '@travel/domain/entity/TripChecklistItemEntity';
import { TripChecklistTemplateEntity } from '@travel/domain/entity/TripChecklistTemplateEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { ChecklistState } from '@travel/domain/enum';
import { computeDue } from '@travel/domain/service/TripChecklistDue';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

type Body = Record<string, unknown>;
type DueFields = { dueDate: null | string; state: ChecklistState };

function toItemOutput(item: DueFields & TripChecklistItemEntity): ChecklistItemApiType {
  return {
    ...(item.daysBefore === null ? {} : { daysBefore: item.daysBefore }),
    ...(item.doneAt ? { doneAt: item.doneAt.toISOString() } : {}),
    ...(item.doneBy ? { doneBy: item.doneBy } : {}),
    ...(item.dueDate ? { dueDate: item.dueDate } : {}),
    group: item.group,
    id: item.id,
    ...(item.notes ? { notes: item.notes } : {}),
    state: item.state,
    title: item.title,
    ...(item.travelerId ? { travelerId: item.travelerId } : {}),
  };
}
function toTemplateOutput(template: TripChecklistTemplateEntity): TemplateApiType {
  return {
    id: template.id,
    items: template.items.map((item) => ({
      ...(item.daysBefore === null ? {} : { daysBefore: item.daysBefore }),
      group: item.group,
      ...(item.notes ? { notes: item.notes } : {}),
      perTraveler: item.perTraveler,
      title: item.title,
    })),
    name: template.name,
    ownerId: template.ownerId,
    ownerType: template.owner,
  };
}

// Spec 155: the API resolves the caller, the owners they read, the names of travelers and users and the response
// shapes; the rules live in the use cases.
@Injectable()
export class ChecklistService {
  constructor(
    private readonly getTripChecklistUseCase: GetTripChecklistUseCase,
    private readonly createChecklistItemsUseCase: CreateChecklistItemsUseCase,
    private readonly updateChecklistItemUseCase: UpdateChecklistItemUseCase,
    private readonly deleteChecklistItemUseCase: DeleteChecklistItemUseCase,
    private readonly setChecklistItemDoneUseCase: SetChecklistItemDoneUseCase,
    private readonly clearChecklistItemDoneUseCase: ClearChecklistItemDoneUseCase,
    private readonly applyChecklistTemplatesUseCase: ApplyChecklistTemplatesUseCase,
    private readonly saveTripChecklistAsTemplateUseCase: SaveTripChecklistAsTemplateUseCase,
    private readonly listChecklistTemplatesUseCase: ListChecklistTemplatesUseCase,
    private readonly getChecklistTemplateUseCase: GetChecklistTemplateUseCase,
    private readonly createChecklistTemplateUseCase: CreateChecklistTemplateUseCase,
    private readonly updateChecklistTemplateUseCase: UpdateChecklistTemplateUseCase,
    private readonly deleteChecklistTemplateUseCase: DeleteChecklistTemplateUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
  ) {}

  async apply(userId: string, tripId: string, body: Body): Promise<ApplyApiType> {
    const result = await this.applyChecklistTemplatesUseCase.execute({
      ...(body as { locale?: 'en-US' | 'pt-BR'; templates: never }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });

    return {
      created: result.created,
      items: this.withDue(result.items, result.trip, undefined).map(toItemOutput),
      lookups: await this.lookups(result.trip, result.items),
      skipped: result.skipped,
    };
  }

  async clearDone(userId: string, id: string): Promise<ItemOnlyApiType> {
    const { item, trip } = await this.clearChecklistItemDoneUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      userId,
    });

    return { item: this.one(item, trip) };
  }

  async createItems(userId: string, tripId: string, body: Body): Promise<ItemsWriteApiType> {
    const { items, trip } = await this.createChecklistItemsUseCase.execute({
      ...(body as { title: string }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });

    return {
      items: this.withDue(items, trip, undefined).map(toItemOutput),
      lookups: await this.lookups(trip, items),
    };
  }

  async createTemplate(userId: string, body: Body): Promise<TemplateWriteApiType> {
    const template = await this.createChecklistTemplateUseCase.execute({
      ...(body as { items: never; name: string; ownerId: string; ownerType: OwnerType }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      userId,
    });

    return { template: toTemplateOutput(template) };
  }

  async deleteItem(userId: string, id: string): Promise<void> {
    await this.deleteChecklistItemUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      userId,
    });
  }

  async deleteTemplate(userId: string, id: string): Promise<void> {
    await this.deleteChecklistTemplateUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async get(
    userId: string,
    tripId: string,
    query: { summary?: boolean; today: string },
  ): Promise<ChecklistApiType> {
    const result = await this.getTripChecklistUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      summary: query.summary,
      today: query.today,
      tripId,
    });

    return {
      canWrite: result.canWrite,
      counts: result.counts,
      items: result.items.map(toItemOutput),
      lookups: query.summary ? undefined : await this.lookups(result.trip, result.items),
      ...(result.nextDue ? { nextDue: result.nextDue } : {}),
      suggestedPreset: result.suggestedPreset,
    };
  }

  async getTemplate(userId: string, id: string): Promise<TemplateReadApiType> {
    const { canWrite, template } = await this.getChecklistTemplateUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    return { canWrite, template: toTemplateOutput(template) };
  }

  async listTemplates(userId: string, locale?: 'en-US' | 'pt-BR'): Promise<TemplatesApiType> {
    const result = await this.listChecklistTemplatesUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      locale,
    });

    return {
      items: result.items.map((item) => ({
        canWrite: item.canWrite,
        id: item.id,
        itemCount: item.itemCount,
        name: item.name,
        ownerId: item.ownerId,
        ownerType: item.owner,
      })),
      presets: result.presets.map((preset) => ({
        items: preset.items.map((item) => ({
          ...(item.daysBefore === undefined ? {} : { daysBefore: item.daysBefore }),
          group: item.group,
          perTraveler: item.perTraveler,
          title: item.title,
        })),
        key: preset.key,
        name: preset.name,
      })),
    };
  }

  async saveAsTemplate(userId: string, tripId: string, body: Body): Promise<TemplateWriteApiType> {
    const template = await this.saveTripChecklistAsTemplateUseCase.execute({
      ...(body as { name: string; ownerId: string; ownerType: OwnerType }),
      accessibleOwners: await this.getAccessibleOwners(userId),
      tripId,
      userId,
    });

    return { template: toTemplateOutput(template) };
  }

  async setDone(userId: string, id: string): Promise<ItemOnlyApiType> {
    const { item, trip } = await this.setChecklistItemDoneUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
      userId,
    });

    return { item: this.one(item, trip) };
  }

  async updateItem(userId: string, id: string, body: Body): Promise<ItemWriteApiType> {
    const { item, trip } = await this.updateChecklistItemUseCase.execute({
      ...body,
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });

    return { item: this.one(item, trip), lookups: await this.lookups(trip, [item]) };
  }

  async updateTemplate(userId: string, id: string, body: Body): Promise<TemplateWriteApiType> {
    const template = await this.updateChecklistTemplateUseCase.execute({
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

  // The names of the travelers of the trip and of the users who ticked an item (ONE users read).
  private async lookups(
    trip: TripEntity,
    items: { doneBy: null | string }[],
  ): Promise<ChecklistLookupsApiType> {
    const members = new Map(
      trip.travelers.flatMap((traveler) =>
        traveler.userId ? [[traveler.userId, traveler.name] as const] : [],
      ),
    );
    const unknown = items.flatMap((item) =>
      item.doneBy && !members.has(item.doneBy) ? [item.doneBy] : [],
    );
    const found = await this.findUsersByIdsUseCase.execute({ ids: unknown });
    const users = [
      ...[...members.entries()].map(([id, name]) => ({ id, name })),
      ...found.map((user) => ({ id: user.id, name: user.name })),
    ];

    return {
      travelers: trip.travelers.map((traveler) => ({
        id: traveler.id,
        kind: traveler.kind,
        name: traveler.name,
      })),
      users,
    };
  }

  private one(item: TripChecklistItemEntity, trip: TripEntity): ChecklistItemApiType {
    return toItemOutput(this.withDue([item], trip, undefined)[0]);
  }

  // Write responses carry the state against the server's UTC day (the client reads `today` on the GET).
  private withDue(
    items: TripChecklistItemEntity[],
    trip: Pick<TripEntity, 'startDate'>,
    today: string | undefined,
  ): (DueFields & TripChecklistItemEntity)[] {
    const day = today ?? new Date().toISOString().slice(0, 10);

    return items.map((item) => ({
      ...item,
      ...computeDue({
        daysBefore: item.daysBefore,
        doneAt: item.doneAt,
        startDate: trip.startDate ?? '',
        today: day,
      }),
    }));
  }
}
