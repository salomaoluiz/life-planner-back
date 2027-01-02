import { OwnerAccess } from '@routine/domain/entity/OwnerAccess';
import { RoutineTaskGoal } from '@routine/domain/entity/RoutineGoalEntity';
import { RoutineScheduleMode } from '@routine/domain/enum';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { TaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 184: a saved template. It holds no people; `creatorId` never leaves the back end.
export interface RoutineTemplateEntity {
  color: string;
  createdAt: Date;
  creatorId: null | string;
  description: null | string;
  icon: string;
  id: string;
  name: string;
  owner: OwnerType;
  ownerId: string;
  updatedAt: Date;
}
export interface RoutineTemplateItemData {
  taskCount: number;
  taskPreview: string[];
}
export interface RoutineTemplateTaskEntity {
  frequency: TaskFrequency;
  // Spec 191: the goal of the task (applied only to a personal target).
  goal: null | RoutineTaskGoal;
  // Spec 185: the stored choice (null: automatic).
  maintenance: boolean | null;
  name: string;
  notes: null | string;
  position: number;
  // Spec 185: room NAME, resolved by name key in the target owner.
  room: null | string;
  scheduleMode: RoutineScheduleMode;
  time: TaskTimeOfDay;
  weight: number;
}
export interface RoutineTemplateView extends RoutineTemplateEntity, RoutineTemplateItemData {
  canWrite: boolean;
}

// A template of an archived family is readable and usable elsewhere, never changed.
export function toTemplateView(
  template: RoutineTemplateEntity,
  data: RoutineTemplateItemData,
  accessibleOwners: OwnerAccess[],
): RoutineTemplateView {
  const archived = accessibleOwners.some(
    (access) =>
      access.owner === template.owner &&
      access.ownerId === template.ownerId &&
      access.archived === true,
  );

  return { ...template, ...data, canWrite: !archived };
}

const PREVIEW_SIZE = 3;

// The count and the first 3 names of a template read with its tasks (in position order).
export function templateItemData(tasks: RoutineTemplateTaskEntity[]): RoutineTemplateItemData {
  return {
    taskCount: tasks.length,
    taskPreview: [...tasks]
      .sort((a, b) => a.position - b.position)
      .slice(0, PREVIEW_SIZE)
      .map((task) => task.name),
  };
}
