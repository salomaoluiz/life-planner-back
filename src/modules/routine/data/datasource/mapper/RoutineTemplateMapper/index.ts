import { Prisma } from '@db/client';
import { goalColumns, toGoal } from '@routine/data/datasource/mapper/RoutineGoalMapper';
import {
  frequencyColumns,
  timeColumns,
  toFrequency,
  toTime,
} from '@routine/data/datasource/mapper/RoutineTaskMapper';
import {
  TemplateRow,
  TemplateTaskRow,
} from '@routine/data/repository/datasource/IRoutineTemplateDatasource';
import {
  RoutineTemplateEntity,
  RoutineTemplateTaskEntity,
} from '@routine/domain/entity/RoutineTemplateEntity';
import { RoutineScheduleMode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function templateTaskData(
  tasks: RoutineTemplateTaskEntity[],
  templateId: string,
): Prisma.RoutineTemplateTaskCreateManyInput[] {
  return tasks.map((task) => ({
    ...frequencyColumns(task.frequency),
    ...timeColumns(task.time),
    ...goalColumns(task.goal),
    maintenance: task.maintenance,
    name: task.name,
    notes: task.notes,
    position: task.position,
    room_name: task.room,
    schedule_mode: task.scheduleMode,
    template_id: templateId,
    weight: task.weight,
  }));
}
export function toTemplateEntity(row: TemplateRow): RoutineTemplateEntity {
  return {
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
export function toTemplateTaskEntity(row: TemplateTaskRow): RoutineTemplateTaskEntity {
  return {
    frequency: toFrequency(row),
    goal: toGoal(row),
    maintenance: row.maintenance,
    name: row.name,
    notes: row.notes,
    position: row.position,
    room: row.room_name,
    scheduleMode: row.schedule_mode as RoutineScheduleMode,
    time: toTime(row),
    weight: row.weight,
  };
}
