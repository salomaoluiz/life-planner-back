import { Prisma } from '@db/client';
import { RoutineErrorCode, RoutineSwapKind } from '@routine/domain/enum';

import { order, setup, spies } from './index.mocks';

function day(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}
const now = new Date('2026-12-23T12:00:00.000Z');

describe('RoutineSwapDatasource', () => {
  describe('withTasksLock', () => {
    it('SHOULD sort the ids ascending, drop duplicates AND issue ONE FOR UPDATE before the work', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.withTasksLock(['t9', 't1', 't9', 't5'], async () => {
        order.push('work');
      });

      expect(order).toEqual(['transaction', 'lock', 'work']);
      expect(spies.queryRaw).toHaveBeenCalledTimes(1);

      const [strings, ...values] = spies.queryRaw.mock.calls[0];

      expect(strings.join('?')).toContain('ORDER BY "id" FOR UPDATE');
      expect(JSON.stringify(values)).toContain('t1');
      expect(values[0].values).toEqual(['t1', 't5', 't9']);
    });

    it('SHOULD NOT lock anything for an empty list', async () => {
      const datasource = await setup();

      await datasource.withTasksLock([], async () => 'ok');

      expect(spies.queryRaw).not.toHaveBeenCalled();
    });
  });

  describe('unit', () => {
    it('SHOULD insert a PASS with the swap fields null AND a SWAP with its counterpart', async () => {
      const datasource = await setup();

      spies.requestCreate.mockResolvedValue({ id: 'r1' });
      await datasource.withTasksLock(['t1'], async (unit) => {
        await unit.insertRequest({
          dueDate: '2026-12-26',
          expiresAt: now,
          familyId: 'f1',
          kind: RoutineSwapKind.PASS,
          message: null,
          requesterId: 'u1',
          swapDueDate: null,
          swapTaskId: null,
          targetUserId: null,
          taskId: 't1',
        });
        await unit.insertRequest({
          dueDate: '2026-12-26',
          expiresAt: now,
          familyId: 'f1',
          kind: RoutineSwapKind.SWAP,
          message: 'hi',
          requesterId: 'u1',
          swapDueDate: '2026-12-25',
          swapTaskId: 't2',
          targetUserId: 'u2',
          taskId: 't1',
        });
      });

      expect(spies.requestCreate.mock.calls[0][0].data).toMatchObject({
        kind: 'PASS',
        status: 'OPEN',
        swap_due_date: null,
        swap_task_id: null,
        target_user_id: null,
      });
      expect(spies.requestCreate.mock.calls[1][0].data).toMatchObject({
        kind: 'SWAP',
        swap_due_date: day('2026-12-25'),
        swap_task_id: 't2',
        target_user_id: 'u2',
      });
    });

    it('SHOULD answer ALREADY_REQUESTED when the partial unique index refuses a second OPEN request', async () => {
      const datasource = await setup();

      spies.requestCreate.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', { clientVersion: 'test', code: 'P2002' }),
      );

      await expect(
        datasource.withTasksLock(['t1'], async (unit) =>
          unit.insertRequest({
            dueDate: '2026-12-26',
            expiresAt: now,
            familyId: 'f1',
            kind: RoutineSwapKind.PASS,
            message: null,
            requesterId: 'u1',
            swapDueDate: null,
            swapTaskId: null,
            targetUserId: null,
            taskId: 't1',
          }),
        ),
      ).rejects.toMatchObject({
        code: RoutineErrorCode.SWAP_NOT_ALLOWED,
        details: { reason: 'ALREADY_REQUESTED' },
      });
    });

    it('SHOULD find the OPEN requests of an occurrence on the main or the swap side', async () => {
      const datasource = await setup();

      spies.requestFindMany.mockResolvedValue([]);
      await datasource.withTasksLock(['t1'], async (unit) =>
        unit.openRequestsOn('t1', '2026-12-26'),
      );

      expect(spies.requestFindMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { due_date: day('2026-12-26'), task_id: 't1' },
            { swap_due_date: day('2026-12-26'), swap_task_id: 't1' },
          ],
          status: 'OPEN',
        },
      });
    });

    it('SHOULD expire the due OPEN requests of the tasks with ONE updateMany', async () => {
      const datasource = await setup();

      spies.requestUpdateMany.mockResolvedValue({ count: 1 });
      await datasource.withTasksLock(['t1', 't2'], async (unit) =>
        unit.expireDue(['t1', 't2'], now),
      );

      expect(spies.requestUpdateMany).toHaveBeenCalledTimes(1);
      expect(spies.requestUpdateMany.mock.calls[0][0]).toMatchObject({
        data: { resolution: 'TIME', status: 'EXPIRED' },
        where: { expires_at: { lte: now }, status: 'OPEN' },
      });
    });

    it('SHOULD upsert an override by its key AND resolve a request with the patch', async () => {
      const datasource = await setup();

      spies.overrideUpsert.mockResolvedValue({});
      spies.requestUpdate.mockResolvedValue({});
      await datasource.withTasksLock(['t1'], async (unit) => {
        await unit.upsertOverride({
          changedAt: now,
          changedById: 'u1',
          dueDate: '2026-12-26',
          previousUserId: 'u1',
          reason: null,
          requestId: null,
          source: 'DIRECT' as never,
          taskId: 't1',
          userId: 'u2',
        });
        await unit.resolveRequest('r1', {
          resolution: null,
          resolvedAt: now,
          resolvedById: 'u2',
          status: 'ACCEPTED' as never,
        });
      });

      const upsert = spies.overrideUpsert.mock.calls[0][0];

      expect(upsert.where).toEqual({
        task_id_due_date: { due_date: day('2026-12-26'), task_id: 't1' },
      });
      expect(upsert.create).toMatchObject({ task_id: 't1', user_id: 'u2' });
      expect(upsert.update).toMatchObject({ user_id: 'u2' });
      expect(spies.requestUpdate).toHaveBeenCalledWith({
        data: { resolution: null, resolved_at: now, resolved_by_id: 'u2', status: 'ACCEPTED' },
        where: { id: 'r1' },
      });
    });

    it('SHOULD add a dismissal idempotently (upsert) AND list them', async () => {
      const datasource = await setup();

      spies.dismissalUpsert.mockResolvedValue({});
      spies.dismissalFindMany.mockResolvedValue([{ user_id: 'u2' }]);

      const ids = await datasource.withTasksLock(['t1'], async (unit) => {
        await unit.addDismissal('r1', 'u2');

        return unit.dismissals('r1');
      });

      expect(ids).toEqual(['u2']);
      expect(spies.dismissalUpsert.mock.calls[0][0]).toMatchObject({
        update: {},
        where: { request_id_user_id: { request_id: 'r1', user_id: 'u2' } },
      });
    });
  });

  describe('unit reads and deletes', () => {
    it('SHOULD delete an override, find one, find a request AND read a mark by day', async () => {
      const datasource = await setup();

      spies.overrideDeleteMany.mockResolvedValue({ count: 1 });
      spies.overrideFindUnique.mockResolvedValue({ task_id: 't1' });
      spies.requestFindUnique.mockResolvedValue({ id: 'r1' });
      spies.markFindUnique.mockResolvedValue({ id: 'm1' });

      const found = await datasource.withTasksLock(['t1'], async (unit) => {
        await unit.deleteOverride('t1', '2026-12-26');

        return [
          await unit.findOverride('t1', '2026-12-26'),
          await unit.findRequest('r1'),
          await unit.markState('t1', '2026-12-26'),
        ];
      });

      expect(found).toEqual([{ task_id: 't1' }, { id: 'r1' }, { id: 'm1' }]);
      expect(spies.overrideDeleteMany).toHaveBeenCalledWith({
        where: { due_date: day('2026-12-26'), task_id: 't1' },
      });
      expect(spies.overrideFindUnique).toHaveBeenCalledWith({
        where: { task_id_due_date: { due_date: day('2026-12-26'), task_id: 't1' } },
      });
      expect(spies.markFindUnique).toHaveBeenCalledWith({
        where: { task_id_due_date: { due_date: day('2026-12-26'), task_id: 't1' } },
      });
    });

    it('SHOULD rethrow an unknown insert error untouched', async () => {
      const datasource = await setup();
      const boom = new Error('boom');

      spies.requestCreate.mockRejectedValue(boom);

      await expect(
        datasource.withTasksLock(['t1'], async (unit) =>
          unit.insertRequest({
            dueDate: '2026-12-26',
            expiresAt: now,
            familyId: 'f1',
            kind: RoutineSwapKind.PASS,
            message: null,
            requesterId: 'u1',
            swapDueDate: null,
            swapTaskId: null,
            targetUserId: null,
            taskId: 't1',
          }),
        ),
      ).rejects.toBe(boom);
    });
  });

  describe('reads', () => {
    it('SHOULD read the requests of the families with ONE joined findMany that carries the dismissals', async () => {
      const datasource = await setup();

      spies.requestFindMany.mockResolvedValue([]);
      await datasource.findRequestsForFamilies({ familyIds: ['f1'], since: now, userId: 'u1' });

      expect(spies.requestFindMany).toHaveBeenCalledTimes(1);

      const call = spies.requestFindMany.mock.calls[0][0];

      expect(call.relationLoadStrategy).toBe('join');
      expect(call.include).toEqual({ dismissals: { select: { user_id: true } } });
      expect(call.where.family_id).toEqual({ in: ['f1'] });
    });

    it('SHOULD NOT query without families, without overrides tasks or without ids', async () => {
      const datasource = await setup();

      await expect(
        datasource.findRequestsForFamilies({ familyIds: [], since: now, userId: 'u1' }),
      ).resolves.toEqual([]);
      await expect(
        datasource.findOverridesBetween([], '2026-12-21', '2026-12-28'),
      ).resolves.toEqual([]);
      await expect(datasource.findOpenIds([], now)).resolves.toEqual([]);
      await expect(datasource.expireDueForFamilies([], now)).resolves.toBe(0);
      await expect(datasource.deleteOverridesByDates('t1', [])).resolves.toBe(0);
      expect(spies.requestFindMany).not.toHaveBeenCalled();
      expect(spies.overrideFindMany).not.toHaveBeenCalled();
    });

    it('SHOULD expire the due requests of the families with ONE updateMany', async () => {
      const datasource = await setup();

      spies.requestUpdateMany.mockResolvedValue({ count: 3 });

      await expect(datasource.expireDueForFamilies(['f1'], now)).resolves.toBe(3);
      expect(spies.requestUpdateMany).toHaveBeenCalledTimes(1);
    });

    it('SHOULD read the overrides of the tasks in the window', async () => {
      const datasource = await setup();

      spies.overrideFindMany.mockResolvedValue([]);
      await datasource.findOverridesBetween(['t1'], '2026-12-16', '2027-01-06');

      expect(spies.overrideFindMany).toHaveBeenCalledWith({
        where: {
          due_date: { gte: day('2026-12-16'), lte: day('2027-01-06') },
          task_id: { in: ['t1'] },
        },
      });
    });

    it('SHOULD read the task refs with ONE joined query AND none for an empty list', async () => {
      const datasource = await setup();

      spies.taskFindMany.mockResolvedValue([]);
      await expect(datasource.findTaskRefs([])).resolves.toEqual([]);
      await datasource.findTaskRefs(['t1', 't2']);

      expect(spies.taskFindMany).toHaveBeenCalledTimes(1);
      expect(spies.taskFindMany.mock.calls[0][0]).toMatchObject({
        relationLoadStrategy: 'join',
        where: { id: { in: ['t1', 't2'] } },
      });
    });

    it('SHOULD read one request by id with no lock', async () => {
      const datasource = await setup();

      spies.requestFindUnique.mockResolvedValue({ id: 'r1' });

      await expect(datasource.findRequest('r1')).resolves.toEqual({ id: 'r1' });
      expect(spies.requestFindUnique).toHaveBeenCalledWith({ where: { id: 'r1' } });
      expect(spies.queryRaw).not.toHaveBeenCalled();
    });

    it('SHOULD return only the OPEN ids that are not expired', async () => {
      const datasource = await setup();

      spies.requestFindMany.mockResolvedValue([{ id: 'r1' }]);

      await expect(datasource.findOpenIds(['r1', 'r2'], now)).resolves.toEqual(['r1']);
      expect(spies.requestFindMany).toHaveBeenCalledWith({
        select: { id: true },
        where: { expires_at: { gt: now }, id: { in: ['r1', 'r2'] }, status: 'OPEN' },
      });
    });
  });

  describe('cascades', () => {
    it('SHOULD cancel the OPEN requests where the member is requester or target as MEMBER_LEFT', async () => {
      const datasource = await setup();

      spies.requestUpdateMany.mockResolvedValue({ count: 2 });

      await expect(datasource.cancelOpenForMember('f1', 'u1')).resolves.toBe(2);
      expect(spies.requestUpdateMany.mock.calls[0][0]).toMatchObject({
        data: { resolution: 'MEMBER_LEFT', status: 'CANCELLED' },
        where: {
          family_id: 'f1',
          OR: [{ requester_id: 'u1' }, { target_user_id: 'u1' }],
          status: 'OPEN',
        },
      });
    });

    it('SHOULD cancel the OPEN requests of a task on either side with the given resolution', async () => {
      const datasource = await setup();

      spies.requestUpdateMany.mockResolvedValue({ count: 1 });
      await datasource.cancelOpenForTask('t1', 'TASK_EDITED' as never);

      expect(spies.requestUpdateMany.mock.calls[0][0]).toMatchObject({
        data: { resolution: 'TASK_EDITED', status: 'CANCELLED' },
        where: { OR: [{ task_id: 't1' }, { swap_task_id: 't1' }], status: 'OPEN' },
      });
    });

    it('SHOULD cancel the OPEN requests of every task of an archived routine', async () => {
      const datasource = await setup();

      spies.requestUpdateMany.mockResolvedValue({ count: 2 });

      await expect(datasource.cancelOpenForRoutine('r1', 'TASK_EDITED' as never)).resolves.toBe(2);
      expect(spies.requestUpdateMany.mock.calls[0][0]).toMatchObject({
        data: { resolution: 'TASK_EDITED', status: 'CANCELLED' },
        where: {
          OR: [{ task: { routine_id: 'r1' } }, { swap_task: { routine_id: 'r1' } }],
          status: 'OPEN',
        },
      });
    });

    it('SHOULD delete the dismissals AND the overrides of a member in the family', async () => {
      const datasource = await setup();

      spies.dismissalDeleteMany.mockResolvedValue({ count: 1 });
      spies.overrideDeleteMany.mockResolvedValue({ count: 2 });

      await expect(datasource.deleteDismissalsByUser('f1', 'u1')).resolves.toBe(1);
      await expect(datasource.deleteOverridesByUser('f1', 'u1')).resolves.toBe(2);
      expect(spies.dismissalDeleteMany).toHaveBeenCalledWith({
        where: { request: { family_id: 'f1' }, user_id: 'u1' },
      });
      expect(spies.overrideDeleteMany).toHaveBeenCalledWith({
        where: { task: { routine: { owner: 'FAMILY', owner_id: 'f1' } }, user_id: 'u1' },
      });
    });

    it('SHOULD delete old resolved rows by resolved_at (or updated_at) AND long-expired OPEN rows', async () => {
      const datasource = await setup();

      spies.requestDeleteMany.mockResolvedValue({ count: 4 });

      await expect(datasource.deleteResolvedBefore(now)).resolves.toBe(4);
      expect(spies.requestDeleteMany.mock.calls[0][0].where.OR).toEqual([
        { resolved_at: { lt: now }, status: { not: 'OPEN' } },
        { resolved_at: null, status: { not: 'OPEN' }, updated_at: { lt: now } },
        { expires_at: { lt: now }, status: 'OPEN' },
      ]);
    });
  });
});
