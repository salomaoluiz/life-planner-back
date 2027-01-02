import { FloatingMarkRow } from '@routine/data/repository/datasource/IRoutineMarkDatasource';
import { RoutineMarkStatus } from '@routine/domain/enum';
import { RoutineMarkWrite } from '@routine/domain/repository';

import { toFloatingMark, toMarkData, toMarkEntity } from './index';

const at = new Date('2026-12-21T12:00:00.000Z');

describe('RoutineTaskMarkMapper', () => {
  it('SHOULD map a row to the entity with dates as YYYY-MM-DD', () => {
    expect(
      toMarkEntity({
        created_at: at,
        done_by_id: 'u1',
        done_on: new Date('2026-12-21T00:00:00.000Z'),
        due_date: new Date('2026-12-24T00:00:00.000Z'),
        expense_row_id: null,
        id: 'm1',
        marked_at: at,
        marked_by_id: 'u2',
        note: 'Filter was dirty',
        points: null,
        skip_reason: null,
        skip_reason_key: null,
        status: 'DONE',
        stock_gesture_id: null,
        task_id: 't1',
        turn_user_id: 'u3',
        updated_at: at,
        weight: 3,
      }),
    ).toEqual({
      doneById: 'u1',
      doneOn: '2026-12-21',
      dueDate: '2026-12-24',
      expenseRowId: null,
      id: 'm1',
      markedAt: at,
      markedById: 'u2',
      note: 'Filter was dirty',
      points: null,
      skipReason: null,
      skipReasonKey: null,
      status: 'DONE',
      stockGestureId: null,
      taskId: 't1',
      turnUserId: 'u3',
      weight: 3,
    });
  });

  it('SHOULD write every mutable column so a replace clears what the status does not keep', () => {
    const write = {
      doneById: null,
      doneOn: '2026-12-21',
      dueDate: '2026-12-21',
      id: 'm1',
      markedAt: at,
      markedById: 'u1',
      note: null,
      skipReason: 'later',
      skipReasonKey: 'NO_TIME',
      status: 'SKIPPED',
      taskId: 't1',
      weight: 4,
    } as RoutineMarkWrite;

    expect(toMarkData(write)).toEqual({
      done_by_id: null,
      done_on: new Date('2026-12-21T00:00:00.000Z'),
      marked_at: at,
      marked_by_id: 'u1',
      note: null,
      points: null,
      skip_reason: 'later',
      skip_reason_key: 'NO_TIME',
      status: 'SKIPPED',
      weight: 4,
    });
  });

  it('SHOULD keep a null weight for a legacy or personal mark', () => {
    expect(
      toMarkEntity({
        created_at: at,
        done_by_id: null,
        done_on: new Date('2026-12-21T00:00:00.000Z'),
        due_date: new Date('2026-12-21T00:00:00.000Z'),
        expense_row_id: null,
        id: 'm1',
        marked_at: at,
        marked_by_id: null,
        note: null,
        points: null,
        skip_reason: null,
        skip_reason_key: null,
        status: 'DONE',
        stock_gesture_id: null,
        task_id: 't1',
        turn_user_id: null,
        updated_at: at,
        weight: null,
      }).weight,
    ).toBeNull();
  });

  it('SHOULD write the note of a DONE mark AND clear it when the write has none', () => {
    const write = {
      doneById: 'u1',
      doneOn: '2026-12-21',
      dueDate: '2026-12-21',
      id: 'm1',
      markedAt: at,
      markedById: 'u1',
      note: 'Changed the filter',
      skipReason: null,
      skipReasonKey: null,
      status: 'DONE',
      taskId: 't1',
      turnUserId: null,
      weight: null,
    } as RoutineMarkWrite;

    expect(toMarkData(write).note).toBe('Changed the filter');
    expect(toMarkData({ ...write, note: undefined }).note).toBeNull();
  });

  it('SHOULD leave the stored gesture alone WHEN the write has none AND write or clear it WHEN given', () => {
    const write = {
      markedAt: at,
      markedById: 'u1',
      skipReason: null,
      skipReasonKey: null,
      status: 'DONE',
      taskId: 't1',
      turnUserId: null,
      weight: null,
    } as RoutineMarkWrite;

    expect(toMarkData(write)).not.toHaveProperty('stock_gesture_id');
    expect(toMarkData({ ...write, stockGestureId: 'g-1' }).stock_gesture_id).toBe('g-1');
    expect(toMarkData({ ...write, stockGestureId: null }).stock_gesture_id).toBeNull();
  });

  it('SHOULD always write the points of a replace AND clear them WHEN the write has none (spec 189)', () => {
    const write = {
      markedAt: at,
      markedById: 'u1',
      skipReason: null,
      skipReasonKey: null,
      status: 'DONE',
      taskId: 't1',
      turnUserId: null,
      weight: 3,
    } as RoutineMarkWrite;

    expect(toMarkData({ ...write, points: 20 }).points).toBe(20);
    expect(toMarkData(write).points).toBeNull();
  });

  it('SHOULD map the stock gesture of a row', () => {
    const row = {
      created_at: at,
      done_by_id: 'u1',
      done_on: new Date('2026-12-21T00:00:00.000Z'),
      due_date: new Date('2026-12-21T00:00:00.000Z'),
      id: 'm1',
      marked_at: at,
      marked_by_id: 'u1',
      note: null,
      skip_reason: null,
      skip_reason_key: null,
      status: 'DONE',
      stock_gesture_id: '5b1f2a9e-0000-4000-8000-000000000001',
      task_id: 't1',
      turn_user_id: null,
      updated_at: at,
      weight: null,
    } as FloatingMarkRow;

    expect(toMarkEntity(row).stockGestureId).toBe('5b1f2a9e-0000-4000-8000-000000000001');
  });

  it('SHOULD add the marks closed since the rotation to a latest-mark row', () => {
    const row: FloatingMarkRow = {
      closed_since_rotation: 2,
      created_at: at,
      done_by_id: 'u1',
      done_on: new Date('2026-12-21T00:00:00.000Z'),
      due_date: new Date('2026-12-21T00:00:00.000Z'),
      expense_row_id: null,
      id: 'm1',
      marked_at: at,
      marked_by_id: 'u1',
      note: null,
      points: null,
      skip_reason: null,
      skip_reason_key: null,
      status: RoutineMarkStatus.DONE,
      stock_gesture_id: null,
      task_id: 't1',
      turn_user_id: null,
      updated_at: at,
      weight: null,
    };

    expect(toFloatingMark(row)).toMatchObject({ closedSinceRotation: 2, dueDate: '2026-12-21' });
    expect(toFloatingMark({ ...row, closed_since_rotation: null }).closedSinceRotation).toBe(0);
  });
});

describe('RoutineTaskMarkMapper expense row (spec 188)', () => {
  it('SHOULD map expenseRowId (null and a value) AND only write it when the caller says so', () => {
    const row = {
      created_at: at,
      done_by_id: 'u1',
      done_on: new Date('2026-12-21T00:00:00.000Z'),
      due_date: new Date('2026-12-21T00:00:00.000Z'),
      expense_row_id: 'row-1',
      id: 'm1',
      marked_at: at,
      marked_by_id: 'u1',
      note: null,
      points: null,
      skip_reason: null,
      skip_reason_key: null,
      status: 'DONE',
      stock_gesture_id: null,
      task_id: 't1',
      turn_user_id: null,
      updated_at: at,
      weight: null,
    } as FloatingMarkRow;
    const write = {
      doneById: 'u1',
      doneOn: '2026-12-21',
      dueDate: '2026-12-21',
      id: 'm1',
      markedAt: at,
      markedById: 'u1',
      skipReason: null,
      skipReasonKey: null,
      status: RoutineMarkStatus.DONE,
      taskId: 't1',
      turnUserId: null,
      weight: null,
    } as RoutineMarkWrite;

    expect(toMarkEntity(row).expenseRowId).toBe('row-1');
    expect(toMarkEntity({ ...row, expense_row_id: null }).expenseRowId).toBeNull();
    expect(toMarkData(write)).not.toHaveProperty('expense_row_id');
    expect(toMarkData({ ...write, expenseRowId: 'row-1' }).expense_row_id).toBe('row-1');
    expect(toMarkData({ ...write, expenseRowId: null }).expense_row_id).toBeNull();
  });
});
