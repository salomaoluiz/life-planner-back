import {
  RoutineSwapKind,
  RoutineSwapStatus,
  RoutineTurnOverrideSource,
} from '@routine/domain/enum';

import { toOverrideData, toOverrideEntity, toRequestCreate, toRequestEntity } from './index';

const at = new Date('2026-12-23T12:00:00.000Z');

describe('RoutineSwapMapper', () => {
  it('SHOULD map a request row to the entity with dates as YYYY-MM-DD', () => {
    expect(
      toRequestEntity({
        created_at: at,
        due_date: new Date('2026-12-26T00:00:00.000Z'),
        expires_at: at,
        family_id: 'f1',
        id: 'r1',
        kind: 'SWAP',
        message: 'hi',
        requester_id: 'u1',
        resolution: null,
        resolved_at: null,
        resolved_by_id: null,
        status: 'OPEN',
        swap_due_date: new Date('2026-12-25T00:00:00.000Z'),
        swap_task_id: 't2',
        target_user_id: 'u2',
        task_id: 't1',
        updated_at: at,
      }),
    ).toEqual({
      createdAt: at,
      dueDate: '2026-12-26',
      expiresAt: at,
      familyId: 'f1',
      id: 'r1',
      kind: 'SWAP',
      message: 'hi',
      requesterId: 'u1',
      resolution: null,
      resolvedAt: null,
      resolvedById: null,
      status: 'OPEN',
      swapDueDate: '2026-12-25',
      swapTaskId: 't2',
      targetUserId: 'u2',
      taskId: 't1',
      updatedAt: at,
    });
  });

  it('SHOULD leave the swap fields null on a PASS row', () => {
    const entity = toRequestEntity({
      created_at: at,
      due_date: new Date('2026-12-26T00:00:00.000Z'),
      expires_at: at,
      family_id: 'f1',
      id: 'r1',
      kind: 'PASS',
      message: null,
      requester_id: null,
      resolution: 'TIME',
      resolved_at: at,
      resolved_by_id: null,
      status: 'EXPIRED',
      swap_due_date: null,
      swap_task_id: null,
      target_user_id: null,
      task_id: 't1',
      updated_at: at,
    });

    expect(entity.swapDueDate).toBeNull();
    expect(entity.swapTaskId).toBeNull();
    expect(entity.requesterId).toBeNull();
    expect(entity.resolution).toBe('TIME');
  });

  it('SHOULD build the create data as OPEN with the swap fields nullable', () => {
    expect(
      toRequestCreate({
        dueDate: '2026-12-26',
        expiresAt: at,
        familyId: 'f1',
        kind: RoutineSwapKind.PASS,
        message: null,
        requesterId: 'u1',
        swapDueDate: null,
        swapTaskId: null,
        targetUserId: null,
        taskId: 't1',
      }),
    ).toEqual({
      due_date: new Date('2026-12-26T00:00:00.000Z'),
      expires_at: at,
      family_id: 'f1',
      kind: 'PASS',
      message: null,
      requester_id: 'u1',
      status: RoutineSwapStatus.OPEN,
      swap_due_date: null,
      swap_task_id: null,
      target_user_id: null,
      task_id: 't1',
    });
  });

  it('SHOULD map an override row both ways', () => {
    const row = {
      changed_at: at,
      changed_by_id: 'u1',
      due_date: new Date('2026-12-26T00:00:00.000Z'),
      previous_user_id: 'u1',
      reason: null,
      request_id: null,
      source: 'DIRECT' as const,
      task_id: 't1',
      user_id: 'u2',
    };

    expect(toOverrideEntity(row)).toEqual({
      changedAt: at,
      changedById: 'u1',
      dueDate: '2026-12-26',
      previousUserId: 'u1',
      reason: null,
      requestId: null,
      source: 'DIRECT',
      taskId: 't1',
      userId: 'u2',
    });
    expect(
      toOverrideData({
        changedAt: at,
        changedById: 'u1',
        dueDate: '2026-12-26',
        previousUserId: 'u1',
        reason: null,
        requestId: null,
        source: RoutineTurnOverrideSource.DIRECT,
        taskId: 't1',
        userId: 'u2',
      }),
    ).toEqual({
      changed_at: at,
      changed_by_id: 'u1',
      previous_user_id: 'u1',
      reason: null,
      request_id: null,
      source: 'DIRECT',
      user_id: 'u2',
    });
  });
});
