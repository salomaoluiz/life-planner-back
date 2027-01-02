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
  const row = await client.routine.findUnique({
    include: { _count: { select: { tasks: { where: { archived_at: null } } } } },
    where: { id },
  });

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
      taskCount: row._count.tasks,
    },
    label: row.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

// Spec 184 FR 22: name, owner and the number of tasks of a saved template.
async function routineTemplate(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.routineTemplate.findUnique({
    include: { _count: { select: { tasks: true } } },
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_TEMPLATE,
    fields: { name: row.name, owner: row.owner, taskCount: row._count.tasks },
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
      room: { select: { name: true } },
      rotation: {
        include: {
          members: { include: { user: { select: { name: true } } }, orderBy: { position: 'asc' } },
        },
      },
      // Spec 188: the latest expense plan of the task (a managed series), joined with the task read.
      finance_recurrences: {
        orderBy: { created_at: 'desc' },
        select: {
          account: { select: { name: true } },
          credit_card: { select: { title: true } },
          next_occurrence_date: true,
          routine_ended_reason: true,
          status: true,
          value: true,
        },
        take: 1,
        where: { routine_managed: true },
      },
      routine: { select: { name: true, owner: true, owner_id: true } },
      // Spec 186: the linked items by name (joined with the task read, no extra statement).
      stock_items: {
        include: { item: { select: { description: true } } },
        orderBy: { position: 'asc' },
      },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  // Spec 175 FR 28: the order of the rotation and who starts it, as names.
  const memberNames = (row.rotation?.members ?? []).map((member) => member.user.name);
  const plan = row.finance_recurrences[0];

  return {
    bookingDate: day(row.start_date),
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_TASK,
    fields: {
      archived: row.archived_at !== null,
      assignees: row.assignees.map((assignee) => assignee.user.name).sort(),
      assignmentMode: row.assignment_mode,
      endDate: day(row.end_date),
      // Spec 188 FR 17: value, source name and next date of the plan; an ended plan says why (plan removal and end show as changes).
      expensePlan: plan
        ? {
            endedReason: plan.status === 'ENDED' ? plan.routine_ended_reason : null,
            nextDate: day(plan.next_occurrence_date),
            source: plan.account?.name ?? plan.credit_card?.title ?? null,
            status: plan.status,
            value: plan.value,
          }
        : null,
      frequencyInterval: row.frequency_interval,
      frequencyKind: row.frequency_kind,
      frequencyUnit: row.frequency_unit,
      // Spec 191 FR 24: the goal set, changed or removed is part of the task update (amounts as numbers, the unit and its label).
      goal: row.goal_amount
        ? {
            amount: Number(row.goal_amount),
            step: Number(row.goal_step),
            unit: row.goal_unit,
            unitLabel: row.goal_unit_label,
          }
        : null,
      lastDoneBefore: day(row.last_done_before),
      maintenance: row.maintenance,
      name: row.name,
      notes: row.notes,
      period: row.day_period,
      roomName: row.room?.name ?? null,
      rotationMembers: memberNames,
      rotationStart: row.rotation ? (memberNames[row.rotation.anchor_position] ?? null) : null,
      rotationUnit: row.rotation?.unit ?? null,
      routine: row.routine.name,
      scheduleChangedOn: day(row.schedule_changed_on),
      scheduleMode: row.schedule_mode,
      startDate: day(row.start_date),
      stockItems: row.stock_items.map((link) => ({
        name: link.item.description,
        quantity: link.quantity.toString(),
        unit: link.unit,
      })),
      stockMode: row.stock_mode,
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
      // Spec 188 FR 17: the row the mark created from the task expense plan.
      expense_row: { select: { date: true, value: true } },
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
      expense: row.expense_row
        ? { date: day(row.expense_row.date), value: row.expense_row.value }
        : null,
      markedBy: row.marked_by?.name ?? null,
      note: row.note,
      points: row.points,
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

// Spec 185 FR 3: name, color, icon, position and owner of a room.
async function routineRoom(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.routineRoom.findUnique({ where: { id } });

  if (!row) {
    return null;
  }

  return {
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_ROOM,
    fields: {
      color: row.color,
      icon: row.icon,
      name: row.name,
      owner: row.owner,
      position: row.position,
    },
    label: row.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, row.owner, row.owner_id)],
  };
}

// Spec 177 FR 25: kind, status, the two occurrences, who asked, who was asked and the note; names only.
async function routineSwapRequest(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.routineSwapRequest.findUnique({
    include: {
      requester: { select: { name: true } },
      swap_task: { select: { name: true } },
      target: { select: { name: true } },
      task: { select: { name: true, routine: { select: { name: true } } } },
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
    entityType: ActivityEntityType.ROUTINE_SWAP_REQUEST,
    fields: {
      dueDate: day(row.due_date),
      kind: row.kind,
      message: row.message,
      requester: row.requester?.name ?? null,
      routine: row.task.routine.name,
      status: row.status,
      swapDueDate: day(row.swap_due_date) ?? null,
      swapTask: row.swap_task?.name ?? null,
      target: row.target?.name ?? null,
      task: row.task.name,
    },
    label: row.task.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, 'FAMILY', row.family_id)],
  };
}
// Spec 177 FR 25 and decision 8: the entity id is `<taskId>:<dueDate>`. The snapshot carries the task, the date, who had it
// (the override's previous owner) and who has it now (the override, else the single assignee; a rotation turn without an
// override shows no name, the history of the change itself says it went back).
async function routineTurnOverride(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const split = id.lastIndexOf(':');
  const taskId = id.slice(0, Math.max(split, 0));
  const dueDate = id.slice(split + 1);

  if (split <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return null;
  }

  const row = await client.routineTask.findUnique({
    include: {
      assignees: { include: { user: { select: { name: true } } } },
      routine: { select: { name: true, owner: true, owner_id: true } },
      turn_overrides: {
        include: {
          previous_user: { select: { name: true } },
          user: { select: { name: true } },
        },
        where: { due_date: new Date(`${dueDate}T00:00:00.000Z`) },
      },
    },
    relationLoadStrategy: 'join',
    where: { id: taskId },
  });

  if (!row) {
    return null;
  }

  const [override] = row.turn_overrides;
  const single = row.assignees.length === 1 ? row.assignees[0].user.name : null;

  return {
    bookingDate: dueDate,
    entityId: id,
    entityType: ActivityEntityType.ROUTINE_TURN_OVERRIDE,
    fields: {
      dueDate,
      from: override?.previous_user?.name ?? null,
      reason: override?.reason ?? null,
      routine: row.routine.name,
      task: row.name,
      to: override ? override.user.name : single,
    },
    label: row.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, row.routine.owner, row.routine.owner_id)],
  };
}

// Spec 189 FR 26: the switch and the monthly goal of a family (the id is the family id).
async function routinePointsSettings(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.routinePointsSettings.findUnique({
    include: { family: { select: { name: true } } },
    where: { family_id: id },
  });

  if (!row) {
    return null;
  }

  return {
    entityId: row.family_id,
    entityType: ActivityEntityType.ROUTINE_POINTS_SETTINGS,
    fields: {
      enabled: row.enabled,
      goalPoints: row.goal_points,
      goalReward: row.goal_reward,
    },
    label: row.family.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, 'FAMILY', row.family_id)],
  };
}
// Spec 189 FR 26: name, points, description and whether a reward is archived.
async function routineReward(client: PrismaClient, id: string): Promise<ActivitySnapshot | null> {
  const row = await client.routineReward.findUnique({ where: { id } });

  if (!row) {
    return null;
  }

  return {
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_REWARD,
    fields: {
      archived: row.archived_at !== null,
      description: row.description,
      name: row.name,
      points: row.points,
    },
    label: row.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, 'FAMILY', row.family_id)],
  };
}
// Spec 189 FR 26: the reward, its points, the status and who asked and answered (snapshot names, never e-mails).
async function routineRewardRedemption(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.routineRewardRedemption.findUnique({ where: { id } });

  if (!row) {
    return null;
  }

  return {
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_REWARD_REDEMPTION,
    fields: {
      note: row.note,
      points: row.points,
      refuseReason: row.refuse_reason,
      requestedBy: row.requested_by_name,
      resolvedBy: row.resolved_by_name,
      reward: row.reward_name,
      status: row.status,
    },
    label: row.reward_name,
    modules: ROUTINE,
    owners: [await ownerRef(client, 'FAMILY', row.family_id)],
  };
}

// Spec 190 FR 24: routine and task names, the date, the author and the text with the mentions rendered by the current names.
async function routineOccurrenceComment(
  client: PrismaClient,
  id: string,
): Promise<ActivitySnapshot | null> {
  const row = await client.routineOccurrenceComment.findUnique({
    include: {
      author: { select: { name: true } },
      mentions: { include: { user: { select: { id: true, name: true } } } },
      task: {
        select: { name: true, routine: { select: { name: true, owner: true, owner_id: true } } },
      },
    },
    relationLoadStrategy: 'join',
    where: { id },
  });

  if (!row) {
    return null;
  }

  const names = new Map(row.mentions.map((mention) => [mention.user.id, mention.user.name]));
  const text = row.body.replace(
    /@\{([^{}\s]+)\}/g,
    (_all, userId: string) => `@${names.get(userId) ?? 'Ex-membro'}`,
  );

  return {
    bookingDate: day(row.due_date),
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT,
    fields: {
      author: row.author?.name ?? null,
      dueDate: day(row.due_date),
      routine: row.task.routine.name,
      task: row.task.name,
      text,
    },
    label: row.task.name,
    modules: ROUTINE,
    owners: [await ownerRef(client, row.task.routine.owner, row.task.routine.owner_id)],
  };
}

export const ROUTINE_SNAPSHOTS: Partial<Record<ActivityEntityType, SnapshotReader>> = {
  [ActivityEntityType.ROUTINE]: routine,
  [ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT]: routineOccurrenceComment,
  [ActivityEntityType.ROUTINE_POINTS_SETTINGS]: routinePointsSettings,
  [ActivityEntityType.ROUTINE_REWARD]: routineReward,
  [ActivityEntityType.ROUTINE_REWARD_REDEMPTION]: routineRewardRedemption,
  [ActivityEntityType.ROUTINE_ROOM]: routineRoom,
  [ActivityEntityType.ROUTINE_SWAP_REQUEST]: routineSwapRequest,
  [ActivityEntityType.ROUTINE_TASK]: routineTask,
  [ActivityEntityType.ROUTINE_TASK_MARK]: routineTaskMark,
  [ActivityEntityType.ROUTINE_TEMPLATE]: routineTemplate,
  [ActivityEntityType.ROUTINE_TURN_OVERRIDE]: routineTurnOverride,
};
