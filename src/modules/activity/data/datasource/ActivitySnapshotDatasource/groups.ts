import { day, signed } from '@activity/data/datasource/ActivitySnapshotDatasource/helpers';
import { ActivityItemInput } from '@activity/domain/entity/ActivityEntry';
import { ActivityAction, ActivityEntityType, ActivityGroupKind } from '@activity/domain/enum';
import { Prisma, PrismaClient } from '@db/client';

type GroupReader = (client: PrismaClient, id: string) => Promise<ActivityItemInput[]>;

const TX_INCLUDE = { account: true, credit_card: true } as const;

async function categorySubtree(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  // The descendants only: the category itself is the main item of the entry.
  const children = await client.financialCategory.findMany({
    where: { OR: [{ parent_id: id }, { parent: { parent_id: id } }] },
  });

  return children.map((row) => ({
    action: ActivityAction.CREATE,
    entityId: row.id,
    entityType: ActivityEntityType.CATEGORY,
    label: row.name,
    signature: `${row.status}:${row.icon_color}:${row.icon}`,
  }));
}
async function conversionRows(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const rows = await client.investmentOperation.findMany({
    include: { asset: true },
    orderBy: [{ date: 'desc' }, { id: 'asc' }],
    where: { conversion_id: id },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    amountCents: row.total ?? undefined,
    bookingDate: day(row.date),
    currency: row.asset.currency,
    entityId: row.id,
    entityType: ActivityEntityType.OPERATION,
    label: `${row.type} ${row.asset.ticker ?? row.asset.name}`,
    sourceName: row.asset.name,
  }));
}

// Rows a CSV import created: transactions (not the legs of a transfer or split), transfers and splits stamped after
// the start of the request for that owner.
async function createdSince(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const [owner, ownerId, since] = id.split('|');
  const where = {
    created_at: { gte: new Date(since) },
    owner: owner as 'FAMILY' | 'USER',
    owner_id: ownerId,
  };
  const [rows, splits] = await Promise.all([
    transactions(client, { ...where, split_id: null, transfer_id: null }),
    client.financialSplit.findMany({
      include: { account: true, credit_card: true, transactions: true },
      where,
    }),
  ]);

  return [
    ...rows,
    ...splits.map((row) => ({
      action: ActivityAction.CREATE,
      amountCents: row.transactions.reduce((sum, part) => sum + signed(part.value, part.type), 0),
      bookingDate: day(row.date),
      currency: row.currency,
      entityId: row.id,
      entityType: ActivityEntityType.SPLIT,
      label: row.description,
      sourceName: row.account?.name ?? row.credit_card?.title ?? null,
    })),
  ];
}
async function incomeSeriesRows(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const rows = await client.investmentIncome.findMany({
    include: { asset: true },
    orderBy: [{ payment_date: 'desc' }, { id: 'asc' }],
    where: { series_id: id },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    amountCents: row.net_amount,
    bookingDate: day(row.payment_date),
    currency: row.currency,
    entityId: row.id,
    entityType: ActivityEntityType.INCOME,
    label: row.asset.ticker ?? row.asset.name,
    signature: String(row.received),
    sourceName: row.asset.name,
  }));
}
async function recurrenceRows(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const [rows, transfers, splits] = await Promise.all([
    transactions(client, { recurrence_id: id, split_id: null, transfer_id: null }),
    client.financialTransfer.findMany({
      include: { from_account: true },
      where: { recurrence_id: id },
    }),
    client.financialSplit.findMany({
      include: { account: true, credit_card: true, transactions: true },
      where: { recurrence_id: id },
    }),
  ]);

  return [
    ...rows,
    ...transfers.map((row) => ({
      action: ActivityAction.CREATE,
      amountCents: -row.amount_out,
      bookingDate: day(row.date_out),
      currency: row.currency_out,
      entityId: row.id,
      entityType: ActivityEntityType.TRANSFER,
      label: row.description,
      sourceName: row.from_account?.name ?? null,
    })),
    ...splits.map((row) => ({
      action: ActivityAction.CREATE,
      amountCents: row.transactions.reduce((sum, part) => sum + signed(part.value, part.type), 0),
      bookingDate: day(row.date),
      currency: row.currency,
      entityId: row.id,
      entityType: ActivityEntityType.SPLIT,
      label: row.description,
      sourceName: row.account?.name ?? row.credit_card?.title ?? null,
    })),
  ];
}
async function transactions(
  client: PrismaClient,
  where: Prisma.FinancialTransactionWhereInput,
): Promise<ActivityItemInput[]> {
  const rows = await client.financialTransaction.findMany({
    include: TX_INCLUDE,
    orderBy: [{ date: 'desc' }, { id: 'asc' }],
    where,
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    amountCents: signed(row.value, row.type),
    bookingDate: day(row.date),
    currency: row.currency,
    entityId: row.id,
    entityType: ActivityEntityType.TRANSACTION,
    label: row.description,
    sourceName: row.account?.name ?? row.credit_card?.title ?? null,
  }));
}
async function tripChecklistItems(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const rows = await client.tripChecklistItem.findMany({
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    where: { trip_id: id },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_CHECKLIST_ITEM,
    label: row.title,
    signature: `${row.title}:${row.group}:${row.days_before}:${row.traveler_id}`,
  }));
}
// Spec 179: the marks of one task between two dates (inclusive); id is `<taskId>|<fromDate>|<toDate>`.
async function routineTaskMarks(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const [taskId, from, to] = id.split('|');
  const rows = await client.routineTaskMark.findMany({
    include: { task: { select: { name: true } } },
    orderBy: [{ due_date: 'asc' }, { id: 'asc' }],
    where: { due_date: { gte: new Date(from), lte: new Date(to) }, task_id: taskId },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    bookingDate: day(row.due_date),
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_TASK_MARK,
    label: row.task.name,
    signature: `${row.status}:${row.skip_reason_key ?? ''}:${row.skip_reason ?? ''}`,
  }));
}
// Spec 190: the comments of one occurrence (id is `<taskId>|<dueDate>`); a mark written with a comment lists it as an item.
async function routineMarkComments(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const [taskId, dueDate] = id.split('|');
  const rows = await client.routineOccurrenceComment.findMany({
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    where: { due_date: new Date(dueDate), task_id: taskId },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    bookingDate: dueDate,
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_OCCURRENCE_COMMENT,
    label: row.body.replace(/@\{[^{}\s]+\}/g, '@').slice(0, 80),
    signature: row.body,
  }));
}
// Spec 187: the transactions linked to a routine (description, date, amount, task name); id is the routine id. The groups
// move whole, so a link, an unlink or a task change lists every row it touched.
async function routineExpenseLinks(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const rows = await client.financialTransaction.findMany({
    include: { account: true, credit_card: true, routine_task: { select: { name: true } } },
    orderBy: [{ date: 'desc' }, { id: 'asc' }],
    where: { routine_id: id },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    amountCents: signed(row.value, row.type),
    bookingDate: day(row.date),
    currency: row.currency,
    entityId: row.id,
    entityType: ActivityEntityType.TRANSACTION,
    label: row.description,
    signature: row.routine_task?.name ?? '',
    sourceName: row.account?.name ?? row.credit_card?.title ?? null,
  }));
}
// Spec 185: the rooms of an owner in order (a reorder); id is the owner id.
async function routineRooms(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const rows = await client.routineRoom.findMany({
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    where: { owner_id: id },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_ROOM,
    label: row.name,
    signature: `${row.name}:${row.position}`,
  }));
}
// Spec 184: the active tasks of a routine as created items; id is the routine id.
async function routineTasks(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const rows = await client.routineTask.findMany({
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    where: { archived_at: null, routine_id: id },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    entityId: row.id,
    entityType: ActivityEntityType.ROUTINE_TASK,
    label: row.name,
    signature: `${row.name}:${row.frequency_kind}/${row.frequency_unit ?? ''}/${row.frequency_interval ?? ''}/${row.weekdays ?? ''}/${row.times_per_week ?? ''}:${row.time_kind}/${row.day_period ?? ''}/${row.time_of_day?.toISOString().slice(11, 16) ?? ''}:${row.weight}`,
  }));
}
async function tripPackingItems(client: PrismaClient, id: string): Promise<ActivityItemInput[]> {
  const rows = await client.tripPackingItem.findMany({
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    where: { trip_id: id },
  });

  return rows.map((row) => ({
    action: ActivityAction.CREATE,
    entityId: row.id,
    entityType: ActivityEntityType.TRIP_PACKING_ITEM,
    label: row.name,
    signature: `${row.name}:${row.category_key}:${row.quantity_mode}:${row.quantity}:${row.quantity_max}:${row.traveler_id}`,
  }));
}

export const GROUP_READERS: Record<ActivityGroupKind, GroupReader> = {
  [ActivityGroupKind.CATEGORY_SUBTREE]: categorySubtree,
  [ActivityGroupKind.CONVERSION_ROWS]: conversionRows,
  [ActivityGroupKind.CREATED_SINCE]: createdSince,
  [ActivityGroupKind.INCOME_SERIES_ROWS]: incomeSeriesRows,
  [ActivityGroupKind.INSTALLMENT_PLAN_ROWS]: async (client, id) =>
    transactions(client, { installment_plan_id: id }),
  [ActivityGroupKind.PREPAYMENT_ROWS]: async (client, id) =>
    transactions(client, { prepayment_id: id }),
  [ActivityGroupKind.RECURRENCE_ROWS]: recurrenceRows,
  [ActivityGroupKind.ROUTINE_EXPENSE_LINKS]: routineExpenseLinks,
  [ActivityGroupKind.ROUTINE_MARK_COMMENTS]: routineMarkComments,
  [ActivityGroupKind.ROUTINE_ROOMS]: routineRooms,
  [ActivityGroupKind.ROUTINE_TASK_MARKS]: routineTaskMarks,
  [ActivityGroupKind.ROUTINE_TASKS]: routineTasks,
  [ActivityGroupKind.SPLIT_ROWS]: async (client, id) => transactions(client, { split_id: id }),
  [ActivityGroupKind.TRANSACTION_IDS]: async (client, id) =>
    id === '' ? [] : transactions(client, { id: { in: id.split(',') } }),
  [ActivityGroupKind.TRIP_CHECKLIST_ITEMS]: tripChecklistItems,
  [ActivityGroupKind.TRIP_PACKING_ITEMS]: tripPackingItems,
};
