import {
  day,
  ownerRef,
  ROUTINE,
  SnapshotReader,
} from '@activity/data/datasource/ActivitySnapshotDatasource/helpers';
import { ActivitySnapshot } from '@activity/domain/entity/ActivitySnapshot';
import { ActivityEntityType } from '@activity/domain/enum';
import { PrismaClient } from '@db/client';

// Spec 173 FR 32: name, description, owner, color, icon and whether it is archived.
async function routine(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.routine.findUnique({ where: { id } });

  if (!row) {
    return null;
  }

  return {
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE,
    fields: {
      archived: row.archived_at !== null,
      color: row.color,
      description: row.description,
      icon: row.icon,
      name: row.name,
      owner: row.owner,
    },
    label: row.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

// Spec 173 FR 32: routine name, task name, note, the frequency fields, the time, assignee names (read from the
// users), start / end and whether it is archived. Names only. Spec 175 adds the mode, the rotation unit, the ordered
// member names and the start member name.
async function routineTask(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.routineTask.findUnique({
    include: {
      assignees: { include: { user: { select: { name: true } } } },
      rotation: {
        include: {
          members: { include: { user: { select: { name: true } } }, orderBy: { position: 'asc' } },
        },
      },
      routine: { select: { name: true, owner: true, owner_id: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  // Spec 175 FR 28: the order of the rotation and who starts it, as names.
  const memberNames = (row.rotation?.members ?? []).map((member) => member.user.name);

  return {
    bookingDate: day(row.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_TASK,
    fields: {
      archived: row.archived_at !== null,
      assignees: row.assignees.map((assignee) => assignee.user.name).sort(),
      assignmentMode: row.assignment_mode,
      endDate: day(row.end_date),
      frequencyInterval: row.frequency_interval,
      frequencyKind: row.frequency_kind,
      frequencyUnit: row.frequency_unit,
      name: row.name,
      notes: row.notes,
      period: row.day_period,
      rotationMembers: memberNames,
      rotationStart: row.rotation ? (memberNames[row.rotation.anchor_position] ?? null) : null,
      rotationUnit: row.rotation?.unit ?? null,
      routine: row.routine.name,
      startDate: day(row.start_date),
      time: row.time_of_day ? row.time_of_day.toISOString().slice(11, 16) : null,
      timeKind: row.time_kind,
      timesPerWeek: row.times_per_week,
      weekdays: row.weekdays,
      weight: row.weight,
    },
    label: row.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, row.routine.owner, row.routine.owner_id)],
  };
}

// Spec 174 FR 32: routine name, task name, due date, status, who did it and who marked it (names only), the day it
// was done and the skip reason. Spec 175 adds the name of the person whose turn it was.
async function routineTaskMark(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.routineTaskMark.findUnique({
    include: {
      done_by: { select: { name: true } },
      marked_by: { select: { name: true } },
      task: {
        select: { name: true, routine: { select: { name: true, owner: true, owner_id: true } } },
      },
      turn_user: { select: { name: true } },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    bookingDate: day(row.due_date),
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_TASK_MARK,
    fields: {
      doneBy: row.done_by?.name ?? null,
      doneOn: day(row.done_on),
      dueDate: day(row.due_date),
      markedBy: row.marked_by?.name ?? null,
      routine: row.task.routine.name,
      skipReason: row.skip_reason,
      skipReasonKey: row.skip_reason_key,
      status: row.status,
      task: row.task.name,
      turn: row.turn_user?.name ?? null,
      weight: row.weight,
    },
    label: row.task.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, row.task.routine.owner, row.task.routine.owner_id)],
  };
}

export const ROUTINE_SNAPSHOTS: Partial<Record<ActivityEntityType, SnapshotReader>> = {
  [ActivityEntityType.ROUTINE]: routine,
  [ActivityEntityType.ROUTINE_TASK]: routineTask,
  [ActivityEntityType.ROUTINE_TASK_MARK]: routineTaskMark,
};
