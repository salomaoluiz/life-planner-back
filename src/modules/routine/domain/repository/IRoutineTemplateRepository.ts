import {
  RoutineTemplateEntity,
  RoutineTemplateItemData,
  RoutineTemplateTaskEntity,
} from '@routine/domain/entity/RoutineTemplateEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface IRoutineTemplateRepository {
  countByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  // P2002 on the name key answers ROUTINE_TEMPLATE_NAME_TAKEN.
  create(
    write: TemplateWrite,
    tasks: RoutineTemplateTaskEntity[],
    creatorId: string,
  ): Promise<RoutineTemplateEntity>;
  delete(id: string): Promise<void>;
  // Idempotent: the number of templates that went (their tasks cascade).
  deleteByOwner(owner: OwnerType, ownerId: string): Promise<number>;
  existsName(owner: OwnerType, ownerId: string, name: string, exceptId?: string): Promise<boolean>;
  findById(id: string): Promise<null | RoutineTemplateEntity>;
  findWithTasks(
    id: string,
  ): Promise<{ tasks: RoutineTemplateTaskEntity[]; template: RoutineTemplateEntity } | null>;
  // Every template of the owners ordered by name key then id: ONE joined read plus the grouped counts.
  listByOwners(
    owners: { owner: OwnerType; ownerId: string }[],
  ): Promise<{ data: RoutineTemplateItemData; template: RoutineTemplateEntity }[]>;
  // Replace: the tasks are swapped (deleteMany THEN createMany, never a nested write), color and icon follow.
  replaceTasks(
    id: string,
    input: { color: string; icon: string; tasks: RoutineTemplateTaskEntity[] },
  ): Promise<RoutineTemplateEntity>;
  update(
    id: string,
    input: { description?: null | string; name?: string },
  ): Promise<RoutineTemplateEntity>;
}
export interface TemplateWrite {
  color: string;
  description: null | string;
  icon: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
}
