import { DayTask } from '@routine/domain/entity/DayTask';
import { RoutineTaskMarkEntity } from '@routine/domain/entity/RoutineTaskMarkEntity';
import {
  MAINTENANCE_SOON_DAYS,
  MISSED_STREAK_LOOKBACK_DAYS,
  OccurrenceStateValue,
  ROUTINE_MARK_WINDOW_DAYS,
  RoutineMarkStatus,
  RoutineScheduleMode,
} from '@routine/domain/enum';
import { addDays } from '@routine/domain/service/LocalDay';
import { isMaintenance, MaintenanceState } from '@routine/domain/service/MaintenanceRule';
import { occurrenceState } from '@routine/domain/service/OccurrenceState';
import { nameKey } from '@routine/domain/service/RoutineRules';
import {
  dueDatesBetween,
  firstDueOnOrAfter,
  openDateOf,
} from '@routine/domain/service/RoutineSchedule';
import { TaskFrequency } from '@routine/domain/value-object/TaskFrequency';

// Spec 179 horizon: the marks and the overdue search of a calendar task reach 67 days back.
export const MAINTENANCE_WINDOW_DAYS = MISSED_STREAK_LOOKBACK_DAYS + ROUTINE_MARK_WINDOW_DAYS;
// The room filter value for the tasks that have no room.
export const MAINTENANCE_NO_ROOM = 'NONE';

export interface MaintenanceItem {
  frequency: TaskFrequency;
  lastDone: {
    daysAgo: number;
    doneById: null | string;
    doneOn: string;
    note: null | string;
  } | null;
  lastDoneBefore: null | string;
  maintenance: MaintenanceState;
  name: string;
  next: MaintenanceNext | null;
  readOnly: boolean;
  roomId: null | string;
  routineId: string;
  scheduleMode: RoutineScheduleMode;
  task: DayTask;
  taskId: string;
}
export interface MaintenanceNext {
  daysOverdue?: number;
  daysUntil?: number;
  dueDate: string;
  state: OccurrenceStateValue.OVERDUE | OccurrenceStateValue.PENDING;
}
export interface MaintenanceResult {
  counts: { later: number; overdue: number; soon: number };
  sections: { later: MaintenanceItem[]; overdue: MaintenanceItem[]; soon: MaintenanceItem[] };
}

function byDate(a: MaintenanceItem, b: MaintenanceItem): number {
  // A series that ended (next null) goes last.
  const left = a.next?.dueDate ?? '9999-12-31';
  const right = b.next?.dueDate ?? '9999-12-31';

  return (
    left.localeCompare(right) ||
    nameKey(a.name).localeCompare(nameKey(b.name)) ||
    a.taskId.localeCompare(b.taskId)
  );
}
function days(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
function nextOf(input: {
  calendarOverdue: Map<string, string>;
  task: DayTask;
  today: string;
}): MaintenanceNext | null {
  const { calendarOverdue, task, today } = input;
  const date =
    task.scheduleMode === RoutineScheduleMode.FROM_LAST_DONE
      ? openDateOf(task)
      : (calendarOverdue.get(task.id) ?? firstDueOnOrAfter(task, today));

  if (date === null) {
    return null;
  }

  return date < today
    ? {
        daysOverdue: days(date, today),
        dueDate: date,
        state: OccurrenceStateValue.OVERDUE,
      }
    : {
        daysUntil: days(today, date),
        dueDate: date,
        state: OccurrenceStateValue.PENDING,
      };
}

// The maintenance tasks with their last and next time, in the three sections of the Maintenance screen. Pure: the tasks come with the
// floating state attached, `latestByTask` is unused by the maths (it is what `attachFloating` read) and `lastDoneByTask` gives the last DONE mark.
export function buildMaintenanceList(input: {
  lastDoneByTask: ReadonlyMap<string, RoutineTaskMarkEntity>;
  readOnlyOwnerIds?: ReadonlySet<string>;
  roomId?: string;
  tasks: DayTask[];
  today: string;
  windowMarks: RoutineTaskMarkEntity[];
}): MaintenanceResult {
  const { lastDoneByTask, today } = input;
  const readOnlyOwnerIds = input.readOnlyOwnerIds ?? new Set<string>();
  const wanted = input.tasks.filter((task) => {
    if (!isMaintenance(task).value) {
      return false;
    }

    if (input.roomId === undefined) {
      return true;
    }

    return input.roomId === MAINTENANCE_NO_ROOM
      ? task.roomId === null
      : task.roomId === input.roomId;
  });
  // The oldest unmarked OVERDUE occurrence of each calendar task inside the horizon (never MISSED).
  const marked = new Set(input.windowMarks.map((mark) => `${mark.taskId}|${mark.dueDate}`));
  const calendarOverdue = new Map<string, string>();

  for (const task of wanted) {
    if (task.scheduleMode !== RoutineScheduleMode.CALENDAR) {
      continue;
    }

    const oldest = dueDatesBetween(task, addDays(today, -MAINTENANCE_WINDOW_DAYS), today).find(
      (dueDate) =>
        !marked.has(`${task.id}|${dueDate}`) &&
        occurrenceState({ clock: { minutes: 0, today }, dueDate, mark: null, task }) ===
          OccurrenceStateValue.OVERDUE,
    );

    if (oldest !== undefined) {
      calendarOverdue.set(task.id, oldest);
    }
  }

  const items: MaintenanceItem[] = wanted.map((task) => {
    const done = lastDoneByTask.get(task.id);

    return {
      frequency: task.frequency,
      lastDone:
        done && done.status === RoutineMarkStatus.DONE
          ? {
              daysAgo: days(done.doneOn, today),
              doneById: done.doneById,
              doneOn: done.doneOn,
              note: done.note,
            }
          : null,
      lastDoneBefore: done ? null : task.lastDoneBefore,
      maintenance: isMaintenance(task),
      name: task.name,
      next: nextOf({ calendarOverdue, task, today }),
      readOnly: readOnlyOwnerIds.has(task.routine.ownerId),
      roomId: task.roomId,
      routineId: task.routine.id,
      scheduleMode: task.scheduleMode,
      task,
      taskId: task.id,
    };
  });
  const limit = addDays(today, MAINTENANCE_SOON_DAYS);
  const overdue = items
    .filter((item) => item.next?.state === OccurrenceStateValue.OVERDUE)
    .sort(
      (a, b) =>
        (b.next?.daysOverdue ?? 0) - (a.next?.daysOverdue ?? 0) ||
        nameKey(a.name).localeCompare(nameKey(b.name)) ||
        a.taskId.localeCompare(b.taskId),
    );
  const open = items.filter((item) => item.next?.state !== OccurrenceStateValue.OVERDUE);
  const soon = open.filter((item) => item.next !== null && item.next.dueDate <= limit).sort(byDate);
  const later = open.filter((item) => item.next === null || item.next.dueDate > limit).sort(byDate);

  return {
    counts: { later: later.length, overdue: overdue.length, soon: soon.length },
    sections: { later, overdue, soon },
  };
}
