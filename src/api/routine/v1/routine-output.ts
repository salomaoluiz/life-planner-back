import { RoutineApiType, TaskApiType } from '@api/routine/v1/dto/routine.dto';
import { RoutineSummaryView } from '@routine/domain/entity/RoutineEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export function toRoutineOutput(
  routine: RoutineSummaryView,
  familyNames: Map<string, string>,
): RoutineApiType {
  return {
    archivedAt: routine.archivedAt ? routine.archivedAt.toISOString() : null,
    assigneeIds: routine.assigneeIds,
    color: routine.color,
    description: routine.description,
    icon: routine.icon,
    id: routine.id,
    name: routine.name,
    owner: {
      id: routine.ownerId,
      name: routine.owner === OwnerType.FAMILY ? (familyNames.get(routine.ownerId) ?? '') : '',
      type: routine.owner,
    },
    readOnly: routine.readOnly,
    taskCount: routine.taskCount,
    taskPreview: routine.taskPreview,
  };
}
export function toTaskOutput(task: RoutineTaskEntity): TaskApiType {
  return {
    archivedAt: task.archivedAt ? task.archivedAt.toISOString() : null,
    assigneeIds: task.assigneeIds,
    assignmentMode: task.assignmentMode,
    endDate: task.endDate,
    frequency: task.frequency,
    id: task.id,
    name: task.name,
    notes: task.notes,
    rotation: task.rotation
      ? {
          anchorDate: task.rotation.anchorDate,
          anchorPosition: task.rotation.anchorPosition,
          memberIds: task.rotation.memberIds,
          unit: task.rotation.unit,
        }
      : null,
    routineId: task.routineId,
    scheduleChangedOn: task.scheduleChangedOn,
    startDate: task.startDate,
    time: task.time,
    weight: task.weight,
  };
}
