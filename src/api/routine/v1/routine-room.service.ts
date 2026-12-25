import { Injectable } from '@nestjs/common';

import {
  MaintenanceApiType,
  MaintenanceQueryApiSchema,
  RoomCreateBodyApiSchema,
  RoomItemApiType,
  RoomListQueryApiSchema,
  RoomOrderApiType,
  RoomOrderBodyApiSchema,
  RoomsApiType,
  RoomUpdateBodyApiSchema,
} from '@api/routine/v1/dto/routine-room.dto';
import { RoutineContextService } from '@api/routine/v1/routine-context.service';
import { StockSnapshots, toLinkLiteOutput, toRoomOutput } from '@api/routine/v1/routine-output';
import { RoutineStockService } from '@api/routine/v1/routine-stock.service';
import { CreateRoutineRoomUseCase } from '@routine/application/use-case/CreateRoutineRoomUseCase';
import { DeleteRoutineRoomUseCase } from '@routine/application/use-case/DeleteRoutineRoomUseCase';
import {
  GetMaintenanceListUseCase,
  MaintenanceItemView,
} from '@routine/application/use-case/GetMaintenanceListUseCase';
import { ListRoutineRoomsUseCase } from '@routine/application/use-case/ListRoutineRoomsUseCase';
import { ReorderRoutineRoomsUseCase } from '@routine/application/use-case/ReorderRoutineRoomsUseCase';
import { UpdateRoutineRoomUseCase } from '@routine/application/use-case/UpdateRoutineRoomUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { validate } from '@shared/infra/validation';
import { FindUsersByIdsUseCase } from '@user/application/use-case/FindUsersByIdsUseCase';

type Body = Record<string, unknown>;

// The task stays inside the use case: only the fields of the contract go out.
function toMaintenanceItem(
  item: MaintenanceItemView,
  snapshots: StockSnapshots,
): MaintenanceApiType['sections']['overdue'][number] {
  return {
    frequency: item.frequency,
    lastDone: item.lastDone,
    lastDoneBefore: item.lastDoneBefore,
    maintenance: item.maintenance,
    name: item.name,
    next: item.next,
    ownerId: item.ownerId,
    ownerType: item.ownerType,
    readOnly: item.readOnly,
    roomId: item.roomId,
    routineId: item.routineId,
    scheduleMode: item.scheduleMode,
    stockItems: toLinkLiteOutput(item.stockLinks, snapshots),
    stockMode: item.stockMode,
    taskId: item.taskId,
  };
}
// Spec 185: the API resolves the caller, the owners they read, the clock, the icon catalog and the names (done-by people and the
// families); the rules live in the use cases. No e-mail or creator id ever leaves.
@Injectable()
export class RoutineRoomService {
  constructor(
    private readonly context: RoutineContextService,
    private readonly listRoutineRoomsUseCase: ListRoutineRoomsUseCase,
    private readonly createRoutineRoomUseCase: CreateRoutineRoomUseCase,
    private readonly updateRoutineRoomUseCase: UpdateRoutineRoomUseCase,
    private readonly reorderRoutineRoomsUseCase: ReorderRoutineRoomsUseCase,
    private readonly deleteRoutineRoomUseCase: DeleteRoutineRoomUseCase,
    private readonly getMaintenanceListUseCase: GetMaintenanceListUseCase,
    private readonly findUsersByIdsUseCase: FindUsersByIdsUseCase,
    private readonly stock: RoutineStockService,
  ) {}

  async create(userId: string, body: Body): Promise<RoomItemApiType> {
    const input = validate(RoomCreateBodyApiSchema, body);
    const { accessibleOwners } = await this.context.access(userId);
    const room = await this.createRoutineRoomUseCase.execute({
      ...input,
      accessibleOwners,
      iconCatalog: await this.context.iconCatalog(input.icon),
      userId,
    });
    return { item: toRoomOutput(room) };
  }

  async delete(userId: string, roomId: string): Promise<void> {
    await this.deleteRoutineRoomUseCase.execute({
      accessibleOwners: (await this.context.access(userId)).accessibleOwners,
      roomId,
    });
  }

  async list(userId: string, query: Body): Promise<RoomsApiType> {
    const input = validate(RoomListQueryApiSchema, query);
    const { accessibleOwners } = await this.context.access(userId);
    const { items, readOnly } = await this.listRoutineRoomsUseCase.execute({
      ...input,
      accessibleOwners,
    });
    return { items: items.map(toRoomOutput), readOnly };
  }
  // Spec 185 FR 20-23: the maintenance list. Names of the people come from ONE `FindUsersByIdsUseCase` call (inside the use case,
  // through the loader); the family names come from the access read.
  async maintenance(userId: string, query: Body): Promise<MaintenanceApiType> {
    const input = validate(MaintenanceQueryApiSchema, query);
    const { accessibleOwners, familyNames } = await this.context.access(userId);
    const { minutes, today } = await this.context.clock(userId);
    const data = await this.getMaintenanceListUseCase.execute({
      accessibleOwners,
      clock: { minutes, today },
      loadUserNames: async (ids: string[]) => this.userNames(ids),
      ownerId: input.ownerId,
      roomId: input.roomId,
      userId,
    });
    const all = [...data.sections.overdue, ...data.sections.soon, ...data.sections.later];
    // One batched stock read, only when a task of the list has links.
    const snapshots = await this.stock.snapshots(
      all.map((item) => ({ stockLinks: item.stockLinks })),
      accessibleOwners,
    );

    return {
      counts: data.counts,
      owners: data.owners.map((owner) => ({
        id: owner.id,
        name: owner.type === OwnerType.FAMILY ? (familyNames.get(owner.id) ?? '') : '',
        readOnly: owner.readOnly,
        type: owner.type,
      })),
      rooms: data.rooms,
      routines: data.routines,
      sections: {
        later: data.sections.later.map((item) => toMaintenanceItem(item, snapshots)),
        overdue: data.sections.overdue.map((item) => toMaintenanceItem(item, snapshots)),
        soon: data.sections.soon.map((item) => toMaintenanceItem(item, snapshots)),
      },
      today: data.today,
    };
  }

  async reorder(userId: string, body: Body): Promise<RoomOrderApiType> {
    const input = validate(RoomOrderBodyApiSchema, body);
    const { accessibleOwners } = await this.context.access(userId);
    const items = await this.reorderRoutineRoomsUseCase.execute({ ...input, accessibleOwners });
    return { items: items.map(toRoomOutput) };
  }

  async update(userId: string, roomId: string, body: Body): Promise<RoomItemApiType> {
    const input = validate(RoomUpdateBodyApiSchema, body);
    const { accessibleOwners } = await this.context.access(userId);
    const room = await this.updateRoutineRoomUseCase.execute({
      ...input,
      accessibleOwners,
      iconCatalog: await this.context.iconCatalog(input.icon),
      roomId,
    });
    return { item: toRoomOutput(room) };
  }
  // The display names (never e-mails); an id with no user has no entry.
  private async userNames(ids: string[]): Promise<Map<string, string>> {
    const users = await this.findUsersByIdsUseCase.execute({ ids });
    return new Map(users.map((user) => [user.id, user.name]));
  }
}
