import { ActivityGroupKind } from '@activity/domain/enum';
import { Database } from '@shared/infra/db/Database';

import { ActivitySnapshotDatasource } from './index';

const date = new Date('2026-10-01T00:00:00.000Z');
const tx = {
  account: { name: 'Conta' },
  credit_card: null,
  currency: 'BRL',
  date,
  description: 'Aluguel',
  id: 't-1',
  type: 'EXPENSE',
  value: 100,
};
const client = {
  financialCategory: { findMany: jest.fn(), findUnique: jest.fn() },
  financialSplit: { findMany: jest.fn() },
  financialTransaction: { findMany: jest.fn() },
  financialTransfer: { findMany: jest.fn() },
  investmentIncome: { findMany: jest.fn() },
  investmentOperation: { findMany: jest.fn() },
  routineOccurrenceComment: { findMany: jest.fn() },
  routineRoom: { findMany: jest.fn() },
  routineTask: { findMany: jest.fn() },
  routineTaskMark: { findMany: jest.fn() },
  tripChecklistItem: { findMany: jest.fn() },
  tripPackingItem: { findMany: jest.fn() },
};
const setup = new ActivitySnapshotDatasource({ client } as unknown as Database);

beforeEach(() => {
  jest.resetAllMocks();
  client.financialTransaction.findMany.mockResolvedValue([tx]);
});

describe('readGroup', () => {
  it('SHOULD read the rows of a plan, a prepayment AND a split as signed transactions', async () => {
    for (const kind of [
      ActivityGroupKind.INSTALLMENT_PLAN_ROWS,
      ActivityGroupKind.PREPAYMENT_ROWS,
      ActivityGroupKind.SPLIT_ROWS,
    ]) {
      await expect(setup.readGroup(kind, 'x')).resolves.toEqual([
        expect.objectContaining({
          amountCents: -100,
          bookingDate: '2026-10-01',
          entityId: 't-1',
          entityType: 'TRANSACTION',
          sourceName: 'Conta',
        }),
      ]);
    }
  });

  it('SHOULD read transactions, transfers AND splits of a recurrence', async () => {
    client.financialTransfer.findMany.mockResolvedValue([
      {
        amount_out: 50,
        currency_out: 'BRL',
        date_out: date,
        description: 'Poupar',
        from_account: { name: 'Conta' },
        id: 'tr-1',
      },
    ]);
    client.financialSplit.findMany.mockResolvedValue([
      {
        account: null,
        credit_card: { title: 'Cartão' },
        currency: 'BRL',
        date,
        description: 'Racha',
        id: 's-1',
        transactions: [tx],
      },
    ]);

    const rows = await setup.readGroup(ActivityGroupKind.RECURRENCE_ROWS, 'r-1');

    expect(rows.map((row) => row.entityType)).toEqual(['TRANSACTION', 'TRANSFER', 'SPLIT']);
    expect(rows[2]).toMatchObject({ amountCents: -100, sourceName: 'Cartão' });
  });

  it('SHOULD read the descendants of a category with a signature of their appearance', async () => {
    client.financialCategory.findMany.mockResolvedValue([
      { icon: 'a', icon_color: 'red', id: 'c-2', name: 'Luz', status: 'ARCHIVED' },
    ]);

    const rows = await setup.readGroup(ActivityGroupKind.CATEGORY_SUBTREE, 'c-1');

    expect(rows.map((row) => [row.label, row.signature])).toEqual([['Luz', 'ARCHIVED:red:a']]);
    client.financialCategory.findMany.mockResolvedValue([]);
    await expect(setup.readGroup(ActivityGroupKind.CATEGORY_SUBTREE, 'leaf')).resolves.toEqual([]);
  });

  it('SHOULD read what a CSV import created for the owner since the request started', async () => {
    client.financialSplit.findMany.mockResolvedValue([]);

    const rows = await setup.readGroup(
      ActivityGroupKind.CREATED_SINCE,
      'USER|u-1|2026-11-27T12:00:00.000Z',
    );

    expect(rows).toHaveLength(1);
    expect(client.financialTransaction.findMany.mock.calls[0][0].where).toEqual({
      created_at: { gte: new Date('2026-11-27T12:00:00.000Z') },
      owner: 'USER',
      owner_id: 'u-1',
      split_id: null,
      transfer_id: null,
    });
  });

  it('SHOULD read the incomes of a series AND the operations of a conversion', async () => {
    client.investmentIncome.findMany.mockResolvedValue([
      {
        asset: { name: 'Petrobras', ticker: 'PETR4' },
        currency: 'BRL',
        id: 'i-1',
        net_amount: 800,
        payment_date: date,
        received: true,
      },
    ]);
    client.investmentOperation.findMany.mockResolvedValue([
      {
        asset: { currency: 'BRL', name: 'Petrobras', ticker: null },
        date,
        id: 'o-1',
        total: 3000,
        type: 'CONVERSION_OUT',
      },
    ]);

    await expect(setup.readGroup(ActivityGroupKind.INCOME_SERIES_ROWS, 's')).resolves.toEqual([
      expect.objectContaining({ entityType: 'INCOME', label: 'PETR4', signature: 'true' }),
    ]);
    await expect(setup.readGroup(ActivityGroupKind.CONVERSION_ROWS, 'c')).resolves.toEqual([
      expect.objectContaining({ entityType: 'OPERATION', label: 'CONVERSION_OUT Petrobras' }),
    ]);
  });

  it('SHOULD read imported transactions by id AND nothing for an empty list', async () => {
    await setup.readGroup(ActivityGroupKind.TRANSACTION_IDS, 'a,b');

    expect(client.financialTransaction.findMany.mock.calls[0][0].where).toEqual({
      id: { in: ['a', 'b'] },
    });
    await expect(setup.readGroup(ActivityGroupKind.TRANSACTION_IDS, '')).resolves.toEqual([]);
  });
});

describe('readGroup of a checklist', () => {
  it('SHOULD read the items of a trip with a signature that changes with the item', async () => {
    client.tripChecklistItem.findMany.mockResolvedValue([
      { days_before: 7, group: 'MONEY', id: 'i-1', title: 'Bank', traveler_id: null },
    ]);

    await expect(setup.readGroup(ActivityGroupKind.TRIP_CHECKLIST_ITEMS, 't-1')).resolves.toEqual([
      {
        action: 'CREATE',
        entityId: 'i-1',
        entityType: 'TRIP_CHECKLIST_ITEM',
        label: 'Bank',
        signature: 'Bank:MONEY:7:null',
      },
    ]);
  });
});

describe('readGroup of a packing list', () => {
  it('SHOULD read the items of a trip with a signature that changes with the category', async () => {
    client.tripPackingItem.findMany.mockResolvedValue([
      {
        category_key: 'clothes',
        id: 'p-1',
        name: 'Socks',
        quantity: 1,
        quantity_max: 7,
        quantity_mode: 'PER_DAY',
        traveler_id: null,
      },
    ]);

    await expect(setup.readGroup(ActivityGroupKind.TRIP_PACKING_ITEMS, 't-1')).resolves.toEqual([
      {
        action: 'CREATE',
        entityId: 'p-1',
        entityType: 'TRIP_PACKING_ITEM',
        label: 'Socks',
        signature: 'Socks:clothes:PER_DAY:1:7:null',
      },
    ]);
  });

  it('SHOULD read the marks of a task in the date range (spec 179)', async () => {
    client.routineTaskMark.findMany.mockResolvedValue([
      {
        due_date: date,
        id: 'm-1',
        skip_reason: null,
        skip_reason_key: 'NO_TIME',
        status: 'SKIPPED',
        task: { name: 'Trash' },
      },
    ]);

    await expect(
      setup.readGroup(ActivityGroupKind.ROUTINE_TASK_MARKS, 'task-1|2026-10-01|2026-10-03'),
    ).resolves.toEqual([
      {
        action: 'CREATE',
        bookingDate: '2026-10-01',
        entityId: 'm-1',
        entityType: 'ROUTINE_TASK_MARK',
        label: 'Trash',
        signature: 'SKIPPED:NO_TIME:',
      },
    ]);
    expect(client.routineTaskMark.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          due_date: { gte: new Date('2026-10-01'), lte: new Date('2026-10-03') },
          task_id: 'task-1',
        },
      }),
    );
  });

  it('SHOULD sign a skipped mark with its free-text reason AND an empty key (spec 179)', async () => {
    client.routineTaskMark.findMany.mockResolvedValue([
      {
        due_date: date,
        id: 'm-2',
        skip_reason: 'Sick',
        skip_reason_key: null,
        status: 'SKIPPED',
        task: { name: 'Trash' },
      },
    ]);

    await expect(
      setup.readGroup(ActivityGroupKind.ROUTINE_TASK_MARKS, 'task-1|2026-10-01|2026-10-03'),
    ).resolves.toMatchObject([{ entityId: 'm-2', signature: 'SKIPPED::Sick' }]);
  });

  it('SHOULD read the active tasks of a routine as created items', async () => {
    client.routineTask.findMany.mockResolvedValue([
      {
        day_period: 'MORNING',
        frequency_interval: 1,
        frequency_kind: 'INTERVAL',
        frequency_unit: 'WEEK',
        id: 'k-1',
        name: 'Clean',
        time_kind: 'PERIOD',
        time_of_day: null,
        times_per_week: null,
        weekdays: 32,
        weight: 3,
      },
    ]);

    await expect(setup.readGroup(ActivityGroupKind.ROUTINE_TASKS, 'routine-1')).resolves.toEqual([
      {
        action: 'CREATE',
        entityId: 'k-1',
        entityType: 'ROUTINE_TASK',
        label: 'Clean',
        signature: 'Clean:INTERVAL/WEEK/1/32/:PERIOD/MORNING/:3',
      },
    ]);
    expect(client.routineTask.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { archived_at: null, routine_id: 'routine-1' } }),
    );
  });

  it('SHOULD read the rooms of an owner in order as created items (spec 185)', async () => {
    client.routineRoom.findMany.mockResolvedValue([
      { id: 'room-1', name: 'Kitchen', position: 0 },
      { id: 'room-2', name: 'Garage', position: 1 },
    ]);

    await expect(setup.readGroup(ActivityGroupKind.ROUTINE_ROOMS, 'owner-1')).resolves.toEqual([
      {
        action: 'CREATE',
        entityId: 'room-1',
        entityType: 'ROUTINE_ROOM',
        label: 'Kitchen',
        signature: 'Kitchen:0',
      },
      {
        action: 'CREATE',
        entityId: 'room-2',
        entityType: 'ROUTINE_ROOM',
        label: 'Garage',
        signature: 'Garage:1',
      },
    ]);
    expect(client.routineRoom.findMany).toHaveBeenCalledWith({
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      where: { owner_id: 'owner-1' },
    });
  });

  it('SHOULD list the transactions linked to a routine with the task name as the signature (spec 187)', async () => {
    client.financialTransaction.findMany.mockResolvedValue([
      { ...tx, routine_task: { name: 'Yearly vaccine' } },
      { ...tx, id: 't-2', routine_task: null },
    ]);

    await expect(
      setup.readGroup(ActivityGroupKind.ROUTINE_EXPENSE_LINKS, 'routine-1'),
    ).resolves.toEqual([
      expect.objectContaining({
        amountCents: -100,
        bookingDate: '2026-10-01',
        entityId: 't-1',
        entityType: 'TRANSACTION',
        label: 'Aluguel',
        signature: 'Yearly vaccine',
        sourceName: 'Conta',
      }),
      expect.objectContaining({ entityId: 't-2', signature: '' }),
    ]);
    expect(client.financialTransaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { routine_id: 'routine-1' } }),
    );
  });
});

describe('readGroup of the comments of a mark (spec 190)', () => {
  it('SHOULD read the comments of the occurrence with the mentions hidden in the label', async () => {
    client.routineOccurrenceComment.findMany.mockResolvedValue([
      { body: 'oi @{u2} tudo bem', id: 'c-1' },
    ]);

    await expect(
      setup.readGroup(ActivityGroupKind.ROUTINE_MARK_COMMENTS, 'task-1|2026-10-01'),
    ).resolves.toEqual([
      {
        action: 'CREATE',
        bookingDate: '2026-10-01',
        entityId: 'c-1',
        entityType: 'ROUTINE_OCCURRENCE_COMMENT',
        label: 'oi @ tudo bem',
        signature: 'oi @{u2} tudo bem',
      },
    ]);
    expect(client.routineOccurrenceComment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { due_date: date, task_id: 'task-1' } }),
    );
  });
});
