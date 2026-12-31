import { RoutineApiType, TaskApiType } from '@api/routine/v1/dto/routine.dto';
import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineSummaryView } from '@routine/domain/entity/RoutineEntity';
import { RoomRef, RoomView, toRoomRef } from '@routine/domain/entity/RoutineRoomEntity';
import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { isMaintenance } from '@routine/domain/service/MaintenanceRule';
import { openDateOf } from '@routine/domain/service/RoutineSchedule';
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
// Spec 185: `nextDueDate` is the open date of a task counting from the last time done (its `floating` state, or the date the detail
// already computed); null for a calendar task.
export function toTaskOutput(
  task: { nextDueDate?: null | string } & RoutineTaskEntity,
): TaskApiType {
  return {
    archivedAt: task.archivedAt ? task.archivedAt.toISOString() : null,
    assigneeIds: task.assigneeIds,
    assignmentMode: task.assignmentMode,
    endDate: task.endDate,
    frequency: task.frequency,
    id: task.id,
    lastDoneBefore: task.lastDoneBefore,
    maintenance: toMaintenanceOutput(task),
    name: task.name,
    nextDueDate: task.nextDueDate ?? (task.floating ? openDateOf(task) : null),
    notes: task.notes,
    roomId: task.roomId,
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
    scheduleMode: task.scheduleMode,
    startDate: task.startDate,
    time: task.time,
    weight: task.weight,
  };
}
// The computed choice of a task (the stored one wins; without it, automatic).
export function toMaintenanceOutput(
  task: Pick<RoutineTaskEntity, 'frequency' | 'maintenance' | 'scheduleMode'>,
) {
  const { automatic, value } = isMaintenance(task);

  return { automatic, value };
}
export function toRoomRefOutput(room: RoomRef): RoomRef {
  return toRoomRef(room);
}
// Spec 185 decision 7: the rooms IN USE by the returned items, ordered by position (no extra query: they ride on the tasks).
export function roomsInUse(items: { task: Pick<DayTask, 'room'> }[]): RoomRef[] {
  const rooms = new Map<string, RoomRef>();

  for (const { task } of items) {
    if (task.room) {
      rooms.set(task.room.id, toRoomRef(task.room));
    }
  }

  return [...rooms.values()].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}
// `GET rooms` item: the owner as `{ type, id }` plus the count of active tasks.
export function toRoomOutput(room: RoomView) {
  return {
    color: room.color,
    icon: room.icon,
    id: room.id,
    name: room.name,
    owner: { id: room.ownerId, type: room.owner },
    position: room.position,
    taskCount: room.taskCount,
  };
}
