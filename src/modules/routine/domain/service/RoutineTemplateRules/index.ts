import { RoutineTemplateTaskEntity } from '@routine/domain/entity/RoutineTemplateEntity';
import {
  ROUTINE_LIMITS,
  ROUTINE_ROOM_LIMITS,
  ROUTINE_TASK_WEIGHT,
  ROUTINE_TEMPLATE_LIMITS,
  RoutineErrorCode,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { GoalInputValue, GoalRules } from '@routine/domain/service/GoalRules';
import { assertScheduleMode, nameKey } from '@routine/domain/service/RoutineRules';
import { parseTaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { parseTaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';

export interface TemplateTaskDraft {
  frequency: unknown;
  // Spec 191: the goal of the task (dropped when its frequency takes none).
  goal?: GoalInputValue | null;
  // Spec 185: undefined = the automatic choice.
  maintenance?: boolean | null;
  name: string;
  notes?: null | string;
  // Spec 185: the room NAME (1-40 characters), resolved by name key in the owner that uses the template.
  room?: null | string;
  scheduleMode?: RoutineScheduleMode;
  time: unknown;
  weight?: number;
}

// Spec 184 FR 3: 50 templates per owner.
export function assertTemplateLimit(count: number): void {
  if (count >= ROUTINE_TEMPLATE_LIMITS.templates) {
    throw new RoutineError(RoutineErrorCode.ROUTINE_TEMPLATE_LIMIT, 'Too many templates', {
      limit: String(ROUTINE_TEMPLATE_LIMITS.templates),
    });
  }
}
// The boundary (Zod) answers a 400 first; this is the rule the use cases rely on.
export function assertTemplateName(name: string): string {
  const trimmed = name.trim();

  if (trimmed.length < 1 || trimmed.length > ROUTINE_TEMPLATE_LIMITS.nameLength) {
    throw new Error('The template name has 1 to 60 characters');
  }

  return trimmed;
}
// FR 1-2: 1-100 tasks, the 173 frequency/time rules, names unique by the 173 name key, weight 1-5 (default 2).
export function assertTemplateTasks(tasks: TemplateTaskDraft[]): RoutineTemplateTaskEntity[] {
  if (tasks.length < 1 || tasks.length > ROUTINE_TEMPLATE_LIMITS.tasks) {
    throw new Error('A template has 1 to 100 tasks');
  }

  const seen = new Set<string>();

  return tasks.map((task, position) => {
    const name = task.name.trim();

    if (name.length < 1 || name.length > ROUTINE_LIMITS.taskNameLength) {
      throw new Error('The task name has 1 to 80 characters');
    }

    const key = nameKey(name);

    if (seen.has(key)) {
      throw new RoutineError(RoutineErrorCode.TASK_NAME_TAKEN, 'A task with this name exists');
    }

    seen.add(key);

    const mode = task.scheduleMode ?? RoutineScheduleMode.CALENDAR;
    const frequency = parseTaskFrequency(task.frequency, {
      floating: mode === RoutineScheduleMode.FROM_LAST_DONE,
    });

    assertScheduleMode({ frequency, mode });

    const room = task.room?.trim() ?? '';

    if (room.length > ROUTINE_ROOM_LIMITS.nameLength) {
      throw new Error('The room name has 1 to 40 characters');
    }

    const time = parseTaskTimeOfDay(task.time);
    const weight = task.weight ?? ROUTINE_TASK_WEIGHT.DEFAULT;

    if (
      !Number.isInteger(weight) ||
      weight < ROUTINE_TASK_WEIGHT.MIN ||
      weight > ROUTINE_TASK_WEIGHT.MAX
    ) {
      throw new RoutineError(
        RoutineErrorCode.WEIGHT_INVALID,
        'The weight must be an integer from 1 to 5',
      );
    }

    const notes = task.notes?.trim() ?? '';

    return {
      frequency,
      goal: GoalRules.templateGoal(task.goal, {
        frequencyKind: frequency.kind,
        scheduleMode: mode,
      }),
      maintenance: task.maintenance ?? null,
      name,
      notes: notes === '' ? null : notes,
      position,
      room: room === '' ? null : room,
      scheduleMode: mode,
      time,
      weight,
    };
  });
}
