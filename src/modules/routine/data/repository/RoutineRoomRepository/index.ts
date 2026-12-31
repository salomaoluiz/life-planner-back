import { Inject, Injectable } from '@nestjs/common';

import { toRoomEntity, toRoomView } from '@routine/data/datasource/mapper/RoutineRoomMapper';
import { IRoutineRoomDatasource } from '@routine/data/repository/datasource/IRoutineRoomDatasource';
import { RoomView, RoomWrite, RoutineRoomEntity } from '@routine/domain/entity/RoutineRoomEntity';
import { IRoutineRoomRepository, RoomCreate } from '@routine/domain/repository';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class RoutineRoomRepository implements IRoutineRoomRepository {
  constructor(
    @Inject('IRoutineRoomDatasource') private readonly datasource: IRoutineRoomDatasource,
  ) {}

  async countByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.datasource.countByOwner(owner, ownerId);
  }

  async countTasksUsing(roomId: string): Promise<number> {
    return this.datasource.countTasksUsing(roomId);
  }

  async create(write: RoomCreate): Promise<RoutineRoomEntity> {
    return toRoomEntity(await this.datasource.create(write));
  }

  async delete(id: string): Promise<void> {
    await this.datasource.delete(id);
  }

  async deleteByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.datasource.deleteByOwner(owner, ownerId);
  }

  async existsName(
    owner: OwnerType,
    ownerId: string,
    name: string,
    exceptId?: string,
  ): Promise<boolean> {
    return this.datasource.existsName(owner, ownerId, name, exceptId);
  }

  async findById(id: string): Promise<null | RoutineRoomEntity> {
    const row = await this.datasource.findById(id);

    return row ? toRoomEntity(row) : null;
  }

  async findByNames(
    owner: OwnerType,
    ownerId: string,
    names: string[],
  ): Promise<RoutineRoomEntity[]> {
    const keys = new Set(names.map(nameKey));
    const rows = await this.datasource.findByOwner(owner, ownerId);

    return rows.filter((row) => keys.has(nameKey(row.name))).map(toRoomEntity);
  }

  async findSeed(owner: OwnerType, ownerId: string): Promise<Date | null> {
    return this.datasource.findSeed(owner, ownerId);
  }

  async list(owner: OwnerType, ownerId: string): Promise<RoomView[]> {
    return (await this.datasource.list(owner, ownerId)).map(toRoomView);
  }

  async reorder(owner: OwnerType, ownerId: string, ids: string[]): Promise<void> {
    await this.datasource.reorder(owner, ownerId, ids);
  }

  async seed(owner: OwnerType, ownerId: string, rooms: RoomWrite[]): Promise<RoomView[]> {
    return (await this.datasource.seed(owner, ownerId, rooms)).map(toRoomView);
  }

  async update(id: string, input: Partial<RoomWrite>): Promise<RoutineRoomEntity> {
    return toRoomEntity(await this.datasource.update(id, input));
  }
}
