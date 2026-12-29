import { RoutineMarkWrite } from '@routine/domain/repository';

import { toMarkData, toMarkEntity } from './index';

const at = new Date('2026-12-21T12:00:00.000Z');

describe('RoutineTaskMarkMapper', () => {
  it('SHOULD map a row to the entity with dates as YYYY-MM-DD', () => {
    expect(
      toMarkEntity({
        created_at: at,
        done_by_id: 'u1',
        done_on: new Date('2026-12-21T00:00:00.000Z'),
        due_date: new Date('2026-12-24T00:00:00.000Z'),
        id: 'm1',
        marked_at: at,
        marked_by_id: 'u2',
        skip_reason: null,
        skip_reason_key: null,
        status: 'DONE',
        task_id: 't1',
        turn_user_id: 'u3',
        updated_at: at,
        weight: 3,
      }),
    ).toEqual({
      doneById: 'u1',
      doneOn: '2026-12-21',
      dueDate: '2026-12-24',
      id: 'm1',
      markedAt: at,
      markedById: 'u2',
      skipReason: null,
      skipReasonKey: null,
      status: 'DONE',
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
        id: 'm1',
        marked_at: at,
        marked_by_id: null,
        skip_reason: null,
        skip_reason_key: null,
        status: 'DONE',
        task_id: 't1',
        turn_user_id: null,
        updated_at: at,
        weight: null,
      }).weight,
    ).toBeNull();
  });
});
