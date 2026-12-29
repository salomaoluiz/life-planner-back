import { Test } from '@nestjs/testing';

import { RoutineSwapResolution } from '@routine/domain/enum';

import { RoutineSwapRepository } from './index';

const datasource = {
  cancelOpenForMember: jest.fn(),
  cancelOpenForRoutine: jest.fn(),
  cancelOpenForTask: jest.fn(),
  deleteDismissalsByUser: jest.fn(),
  deleteOverridesByDates: jest.fn(),
  deleteOverridesByUser: jest.fn(),
  deleteResolvedBefore: jest.fn(),
  expireDueForFamilies: jest.fn(),
  findOpenIds: jest.fn(),
  findOverridesBetween: jest.fn(),
  findRequest: jest.fn(),
  findRequestsForFamilies: jest.fn(),
  findTaskRefs: jest.fn(),
  withTasksLock: jest.fn(),
};
const at = new Date('2026-12-23T12:00:00.000Z');
const requestRow = {
  created_at: at,
  due_date: new Date('2026-12-26T00:00:00.000Z'),
  expires_at: at,
  family_id: 'f1',
  id: 'r1',
  kind: 'PASS',
  message: null,
  requester_id: 'u1',
  resolution: null,
  resolved_at: null,
  resolved_by_id: null,
  status: 'OPEN',
  swap_due_date: null,
  swap_task_id: null,
  target_user_id: null,
  task_id: 't1',
  updated_at: at,
};
function overrideRow(date: string, user: string) {
  return {
    changed_at: at,
    changed_by_id: null,
    due_date: new Date(`${date}T00:00:00.000Z`),
    previous_user_id: null,
    reason: null,
    request_id: null,
    source: 'DIRECT',
    task_id: 't1',
    user_id: user,
  };
}
async function setup(): Promise<RoutineSwapRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [RoutineSwapRepository, { provide: 'IRoutineSwapDatasource', useValue: datasource }],
  }).compile();

  return module.get(RoutineSwapRepository);
}

describe('RoutineSwapRepository', () => {
  it('SHOULD map the requests AND group the dismissals by request id', async () => {
    const repository = await setup();

    datasource.findRequestsForFamilies.mockResolvedValue([
      { ...requestRow, dismissals: [{ user_id: 'u2' }, { user_id: 'u3' }] },
      { ...requestRow, dismissals: [], id: 'r2' },
    ]);

    const result = await repository.findRequestsForFamilies({
      familyIds: ['f1'],
      since: at,
      userId: 'u1',
    });

    expect(result.requests.map((request) => request.id)).toEqual(['r1', 'r2']);
    expect(result.requests[0].dueDate).toBe('2026-12-26');
    expect([...result.dismissed.entries()]).toEqual([['r1', ['u2', 'u3']]]);
  });

  it('SHOULD delete only the overrides the task no longer supports', async () => {
    const repository = await setup();

    datasource.findOverridesBetween.mockResolvedValue([
      overrideRow('2026-12-23', 'u2'),
      overrideRow('2026-12-25', 'u9'),
    ]);
    datasource.deleteOverridesByDates.mockResolvedValue(1);

    await expect(
      repository.deleteOverridesOutsideSchedule('t1', (override) => override.userId !== 'u9'),
    ).resolves.toBe(1);
    expect(datasource.deleteOverridesByDates).toHaveBeenCalledWith('t1', ['2026-12-25']);
  });

  it('SHOULD map the transaction methods onto the unit', async () => {
    const repository = await setup();
    const unit = {
      addDismissal: jest.fn(),
      deleteOverride: jest.fn(),
      dismissals: jest.fn().mockResolvedValue(['u2']),
      expireDue: jest.fn().mockResolvedValue(1),
      findOverride: jest.fn().mockResolvedValue(overrideRow('2026-12-25', 'u2')),
      findRequest: jest.fn().mockResolvedValueOnce(requestRow).mockResolvedValueOnce(null),
      insertRequest: jest.fn().mockResolvedValue(requestRow),
      markState: jest.fn().mockResolvedValue(null),
      openRequestsOn: jest.fn().mockResolvedValue([requestRow]),
      resolveRequest: jest.fn().mockResolvedValue({ ...requestRow, status: 'ACCEPTED' }),
      upsertOverride: jest.fn().mockResolvedValue(overrideRow('2026-12-25', 'u2')),
    };

    datasource.withTasksLock.mockImplementation(
      async (_ids: string[], work: (u: unknown) => unknown) => work(unit),
    );

    const result = await repository.withTasksLock(['t1'], async (tx) => ({
      dismissals: await tx.dismissals('r1'),
      expired: await tx.expireDue(['t1'], at),
      found: await tx.findRequest('r1'),
      mark: await tx.markState('t1', '2026-12-25'),
      missing: await tx.findRequest('nope'),
      open: await tx.openRequestsOn('t1', '2026-12-26'),
      override: await tx.findOverride('t1', '2026-12-25'),
      resolved: await tx.resolveRequest('r1', {
        resolution: null,
        resolvedAt: at,
        resolvedById: 'u2',
        status: 'ACCEPTED' as never,
      }),
      upserted: await tx.upsertOverride({
        changedAt: at,
        changedById: null,
        dueDate: '2026-12-25',
        previousUserId: null,
        reason: null,
        requestId: null,
        source: 'DIRECT' as never,
        taskId: 't1',
        userId: 'u2',
      }),
    }));

    expect(result.dismissals).toEqual(['u2']);
    expect(result.expired).toBe(1);
    expect(result.found?.id).toBe('r1');
    expect(result.missing).toBeNull();
    expect(result.mark).toBeNull();
    expect(result.open).toHaveLength(1);
    expect(result.override?.dueDate).toBe('2026-12-25');
    expect(result.resolved.status).toBe('ACCEPTED');
    expect(result.upserted.userId).toBe('u2');
  });

  it('SHOULD map the task refs by id with the time of day', async () => {
    const repository = await setup();

    datasource.findTaskRefs.mockResolvedValue([
      {
        day_period: null,
        id: 't1',
        name: 'Trash',
        routine: { id: 'r1', name: 'House' },
        time_kind: 'EXACT',
        time_of_day: new Date('1970-01-01T20:00:00.000Z'),
        weight: 3,
      },
    ]);

    await expect(repository.findTaskRefs(['t1'])).resolves.toEqual(
      new Map([
        [
          't1',
          {
            routineId: 'r1',
            routineName: 'House',
            taskId: 't1',
            taskName: 'Trash',
            time: { kind: 'EXACT', time: '20:00' },
            weight: 3,
          },
        ],
      ]),
    );
  });

  it('SHOULD forward the cascades AND the plain reads', async () => {
    const repository = await setup();

    datasource.cancelOpenForMember.mockResolvedValue(1);
    datasource.cancelOpenForTask.mockResolvedValue(2);
    datasource.cancelOpenForRoutine.mockResolvedValue(7);
    datasource.deleteDismissalsByUser.mockResolvedValue(3);
    datasource.deleteOverridesByUser.mockResolvedValue(4);
    datasource.deleteResolvedBefore.mockResolvedValue(5);
    datasource.expireDueForFamilies.mockResolvedValue(6);
    datasource.findOpenIds.mockResolvedValue(['r1']);
    datasource.findOverridesBetween.mockResolvedValue([overrideRow('2026-12-25', 'u2')]);

    await expect(repository.cancelOpenForMember('f1', 'u1')).resolves.toBe(1);
    await expect(
      repository.cancelOpenForTask('t1', RoutineSwapResolution.TASK_EDITED),
    ).resolves.toBe(2);
    await expect(
      repository.cancelOpenForRoutine('r1', RoutineSwapResolution.TASK_EDITED),
    ).resolves.toBe(7);
    await expect(repository.deleteDismissalsByUser('f1', 'u1')).resolves.toBe(3);
    await expect(repository.deleteOverridesByUser('f1', 'u1')).resolves.toBe(4);
    await expect(repository.deleteResolvedBefore(at)).resolves.toBe(5);
    await expect(repository.expireDueForFamilies(['f1'], at)).resolves.toBe(6);
    await expect(repository.findOpenIds(['r1'], at)).resolves.toEqual(['r1']);
    await expect(
      repository.findOverridesForTask('t1', '2026-12-21', '2026-12-28'),
    ).resolves.toHaveLength(1);
  });

  it('SHOULD map the null branches of the unit AND a stored mark', async () => {
    const repository = await setup();
    const unit = {
      addDismissal: jest.fn().mockResolvedValue(undefined),
      deleteOverride: jest.fn().mockResolvedValue(undefined),
      findOverride: jest.fn().mockResolvedValue(null),
      markState: jest.fn().mockResolvedValue({
        done_by_id: 'u1',
        done_on: new Date('2026-12-25T00:00:00.000Z'),
        due_date: new Date('2026-12-25T00:00:00.000Z'),
        id: 'm1',
        marked_at: at,
        marked_by_id: 'u1',
        skip_reason: null,
        skip_reason_key: null,
        status: 'DONE',
        task_id: 't1',
        turn_user_id: 'u1',
        weight: 1,
      }),
    };

    datasource.withTasksLock.mockImplementation(
      async (_ids: string[], work: (u: unknown) => unknown) => work(unit),
    );

    const result = await repository.withTasksLock(['t1'], async (tx) => {
      await tx.addDismissal('r1', 'u2');
      await tx.deleteOverride('t1', '2026-12-25');

      return {
        mark: await tx.markState('t1', '2026-12-25'),
        override: await tx.findOverride('t1', '2026-12-25'),
      };
    });

    expect(result.override).toBeNull();
    expect(result.mark?.id).toBe('m1');
    expect(unit.addDismissal).toHaveBeenCalledWith('r1', 'u2');
    expect(unit.deleteOverride).toHaveBeenCalledWith('t1', '2026-12-25');
  });

  it('SHOULD return null for a missing request AND the mapped one for a stored request', async () => {
    const repository = await setup();

    datasource.findRequest.mockResolvedValueOnce(null).mockResolvedValueOnce(requestRow);

    await expect(repository.findRequest('x')).resolves.toBeNull();
    await expect(repository.findRequest('r1')).resolves.toMatchObject({ id: 'r1' });
  });
});
