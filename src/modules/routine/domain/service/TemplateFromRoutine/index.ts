import { RoutineTaskEntity } from '@routine/domain/entity/RoutineTaskEntity';
import { RoutineTemplateTaskEntity } from '@routine/domain/entity/RoutineTemplateEntity';
import { ROUTINE_TASK_WEIGHT } from '@routine/domain/enum';
import { nameKey } from '@routine/domain/service/RoutineRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 184 FR 18: the active tasks of a routine as template tasks, in the 173 order (name key, then id). A family routine keeps its
// weights, a personal one stores the default. No dates, assignees or rotation travel.
export function templateTasksFromRoutine(input: {
  ownerType: OwnerType;
  // Spec 185: the rooms of the routine's owner, to turn a room id into the NAME the template stores.
  rooms?: { id: string; name: string }[];
  tasks: RoutineTaskEntity[];
}): RoutineTemplateTaskEntity[] {
  return input.tasks
    .filter((task) => task.archivedAt === null)
    .sort((a, b) => {
      const byName = nameKey(a.name).localeCompare(nameKey(b.name));

      return byName === 0 ? a.id.localeCompare(b.id) : byName;
    })
    .map((task, position) => ({
      frequency: task.frequency,
      // Spec 191: a personal task keeps its goal in the template.
      goal: input.ownerType === OwnerType.USER ? task.goal : null,
      maintenance: task.maintenance,
      name: task.name,
      notes: task.notes,
      position,
      // Spec 185: the room NAME travels (resolved by name key in the target owner); never `lastDoneBefore`.
      room: input.rooms?.find((room) => room.id === task.roomId)?.name ?? null,
      scheduleMode: task.scheduleMode,
      time: task.time,
      weight: input.ownerType === OwnerType.FAMILY ? task.weight : ROUTINE_TASK_WEIGHT.DEFAULT,
    }));
}
