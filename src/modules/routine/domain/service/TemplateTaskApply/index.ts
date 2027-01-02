import { ROUTINE_ROOM_LIMITS, RoutineErrorCode, RoutineScheduleMode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { RoutineTaskWrite } from '@routine/domain/repository';
import { GoalInputValue, GoalRules } from '@routine/domain/service/GoalRules';
import {
  DEFAULT_ROOM_COLOR,
  DEFAULT_ROOM_ICON,
  findRoomPresetByName,
} from '@routine/domain/service/RoomPresets';
import { resolveRoomByName } from '@routine/domain/service/RoomRules';
import {
  assertDates,
  assertScheduleMode,
  assertWeight,
  nameKey,
} from '@routine/domain/service/RoutineRules';
import { parseTaskFrequency } from '@routine/domain/value-object/TaskFrequency';
import { parseTaskTimeOfDay } from '@routine/domain/value-object/TaskTimeOfDay';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface RoomToCreate {
  color: string;
  icon: string;
  name: string;
}
export interface TemplateTaskInput {
  frequency: Record<string, unknown>;
  // Spec 191: copied only to a personal target and a frequency that takes a goal.
  goal?: GoalInputValue | null;
  maintenance?: boolean | null;
  name: string;
  notes?: null | string;
  // Spec 185: the room NAME, resolved by name key in the target owner.
  room?: null | string;
  scheduleMode?: RoutineScheduleMode;
  time: Record<string, unknown>;
  weight?: number;
}

// Spec 185 FR 25: an existing room by name key, else a room to create (the color and icon of the matching suggestion in either
// language, else the default), once per name; at the limit the task simply has no room.
function roomFor(
  name: null | string | undefined,
  rooms: { id: string; name: string }[],
  created: Map<string, RoomToCreate>,
  limit: number,
): { newRoom: RoomToCreate } | { roomId: string } | Record<string, never> {
  const wanted = name?.trim() ?? '';

  if (wanted === '') {
    return {};
  }

  const existing = resolveRoomByName(rooms, wanted);

  if (existing) {
    return { roomId: existing.id };
  }

  const key = nameKey(wanted);
  const planned = created.get(key);

  if (planned) {
    return { newRoom: planned };
  }

  if (rooms.length + created.size >= limit) {
    return {};
  }

  const preset = findRoomPresetByName(wanted);
  const room = {
    color: preset?.color ?? DEFAULT_ROOM_COLOR,
    icon: preset?.icon ?? DEFAULT_ROOM_ICON,
    name: wanted,
  };

  created.set(key, room);

  return { newRoom: room };
}

// Spec 184 FR 13/16: the single place that maps a template task to a task write (every task starts TODAY, no end date, no assignees, no
// rotation). `FAIL` refuses a repeated name, `SKIP` skips the names that exist (accent- and case-insensitive) or repeat inside the request.
export function applyTemplateTasks(input: {
  capacity?: { count: number; limit: number };
  duplicates: 'FAIL' | 'SKIP';
  existingNames: string[];
  ownerType: OwnerType;
  // Spec 185: the current rooms of the target owner (the use case seeds them first) and the room limit.
  roomLimit?: number;
  rooms?: { id: string; name: string }[];
  tasks: TemplateTaskInput[];
  today: string;
}): { roomsToCreate: RoomToCreate[]; skipped: string[]; writes: RoutineTaskWrite[] } {
  const { capacity, duplicates, existingNames, ownerType, tasks, today } = input;
  const rooms = input.rooms ?? [];
  const roomLimit = input.roomLimit ?? ROUTINE_ROOM_LIMITS.rooms;
  const created = new Map<string, RoomToCreate>();
  const taken = new Set(existingNames.map(nameKey));
  const skipped: string[] = [];
  const writes: RoutineTaskWrite[] = [];

  for (const task of tasks) {
    const name = task.name.trim();
    const mode = task.scheduleMode ?? RoutineScheduleMode.CALENDAR;
    const frequency = parseTaskFrequency(task.frequency, {
      floating: mode === RoutineScheduleMode.FROM_LAST_DONE,
    });

    assertScheduleMode({ frequency, mode });

    const time = parseTaskTimeOfDay(task.time);

    assertDates(today, null, frequency.kind);

    // A personal routine ignores the weight; a family one validates it (1-5).
    const weight =
      ownerType === OwnerType.FAMILY ? assertWeight({ ownerType, weight: task.weight }) : undefined;
    const goal =
      ownerType === OwnerType.USER
        ? GoalRules.templateGoal(task.goal, { frequencyKind: frequency.kind, scheduleMode: mode })
        : null;
    const key = nameKey(name);

    if (taken.has(key)) {
      if (duplicates === 'FAIL') {
        throw new RoutineError(RoutineErrorCode.TASK_NAME_TAKEN, 'A task with this name exists');
      }

      skipped.push(name);
      continue;
    }

    taken.add(key);

    const notes = task.notes?.trim() ?? '';
    const room = roomFor(task.room, rooms, created, roomLimit);

    writes.push({
      assigneeIds: [],
      endDate: null,
      frequency,
      ...(goal === null ? {} : { goal }),
      ...(task.maintenance === undefined ? {} : { maintenance: task.maintenance }),
      name,
      notes: notes === '' ? null : notes,
      ...room,
      ...(mode === RoutineScheduleMode.CALENDAR ? {} : { scheduleMode: mode }),
      startDate: today,
      time,
      ...(weight === undefined ? {} : { weight }),
    });
  }

  if (duplicates === 'SKIP' && writes.length === 0) {
    throw new RoutineError(RoutineErrorCode.ROUTINE_TEMPLATE_NOTHING_TO_ADD, 'Nothing to add');
  }

  if (capacity && capacity.count + writes.length > capacity.limit) {
    throw new RoutineError(RoutineErrorCode.TASK_LIMIT, 'Too many tasks', {
      adding: String(writes.length),
      count: String(capacity.count),
      limit: String(capacity.limit),
    });
  }

  return { roomsToCreate: [...created.values()], skipped, writes };
}
