import { Prisma } from '@db/client';
import { RoutineTemplateTaskEntity } from '@routine/domain/entity/RoutineTemplateEntity';
import { TemplateWrite } from '@routine/domain/repository';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface IRoutineTemplateDatasource {
  countByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  create(
    write: TemplateWrite,
    tasks: RoutineTemplateTaskEntity[],
    creatorId: string,
  ): Promise<TemplateRow>;
  delete(id: string): Promise<void>;
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  existsName(owner: OwnerType, ownerId: string, name: string, exceptId?: string): Promise<boolean>;
  findById(id: string): Promise<null | TemplateRow>;
  findWithTasks(id: string): Promise<{ tasks: TemplateTaskRow[]; template: TemplateRow } | null>;
  listByOwners(owners: { owner: OwnerType; ownerId: string }[]): Promise<TemplateListRow[]>;
  replaceTasks(
    id: string,
    input: { color: string; icon: string; tasks: RoutineTemplateTaskEntity[] },
  ): Promise<TemplateRow>;
  update(id: string, input: { description?: null | string; name?: string }): Promise<TemplateRow>;
}
export interface TemplateListRow extends TemplateRow {
  task_count: number;
  task_preview: string[];
}
export type TemplateRow = Prisma.RoutineTemplateGetPayload<object>;
export type TemplateTaskRow = Prisma.RoutineTemplateTaskGetPayload<object>;
