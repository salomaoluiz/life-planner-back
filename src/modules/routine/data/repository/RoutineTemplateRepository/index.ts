import { Inject, Injectable } from '@nestjs/common';

import {
  toTemplateEntity,
  toTemplateTaskEntity,
} from '@routine/data/datasource/mapper/RoutineTemplateMapper';
import { IRoutineTemplateDatasource } from '@routine/data/repository/datasource/IRoutineTemplateDatasource';
import {
  RoutineTemplateEntity,
  RoutineTemplateItemData,
  RoutineTemplateTaskEntity,
} from '@routine/domain/entity/RoutineTemplateEntity';
import { IRoutineTemplateRepository, TemplateWrite } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

@Injectable()
export class RoutineTemplateRepository implements IRoutineTemplateRepository {
  constructor(
    @Inject('IRoutineTemplateDatasource') private readonly datasource: IRoutineTemplateDatasource,
  ) {}

  async countByOwner(owner: OwnerType, ownerId: string): Promise<number> {
    return this.datasource.countByOwner(owner, ownerId);
  }

  async create(
    write: TemplateWrite,
    tasks: RoutineTemplateTaskEntity[],
    creatorId: string,
  ): Promise<RoutineTemplateEntity> {
    return toTemplateEntity(await this.datasource.create(write, tasks, creatorId));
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

  async findById(id: string): Promise<null | RoutineTemplateEntity> {
    const row = await this.datasource.findById(id);

    return row ? toTemplateEntity(row) : null;
  }

  async findWithTasks(
    id: string,
  ): Promise<{ tasks: RoutineTemplateTaskEntity[]; template: RoutineTemplateEntity } | null> {
    const found = await this.datasource.findWithTasks(id);

    return found
      ? {
          tasks: found.tasks.map(toTemplateTaskEntity),
          template: toTemplateEntity(found.template),
        }
      : null;
  }

  async listByOwners(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<{ data: RoutineTemplateItemData; template: RoutineTemplateEntity }[]> {
    const rows = await this.datasource.listByOwners(owners);

    return rows.map((row) => ({
      data: { taskCount: row.task_count, taskPreview: row.task_preview },
      template: toTemplateEntity(row),
    }));
  }

  async replaceTasks(
    id: string,
    input: { color: string; icon: string; tasks: RoutineTemplateTaskEntity[] },
  ): Promise<RoutineTemplateEntity> {
    return toTemplateEntity(await this.datasource.replaceTasks(id, input));
  }

  async update(
    id: string,
    input: { description?: null | string; name?: string },
  ): Promise<RoutineTemplateEntity> {
    return toTemplateEntity(await this.datasource.update(id, input));
  }
}
