import { RoutineRow } from '@routine/data/repository/datasource/IRoutineDatasource';
import { RoutineEntity } from '@routine/domain/entity/RoutineEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function toRoutineEntity(row: RoutineRow): RoutineEntity {
  return {
    archivedAt: row.archived_at,
    color: row.color,
    createdAt: row.created_at,
    creatorId: row.creator_id,
    description: row.description,
    icon: row.icon,
    id: row.id,
    name: row.name,
    owner: row.owner as OwnerType,
    ownerId: row.owner_id,
    updatedAt: row.updated_at,
  };
}
