import { RoutineRedemptionStatus } from '@routine/domain/enum';

import { order, setup, spies } from './index.mocks';

function sqlText(call: unknown[]): string {
  const [first] = call as [{ sql?: string; strings?: string[] } | string[]];

  if (Array.isArray(first)) {
    return first.join('?');
  }

  return first.strings ? first.strings.join('?') : String(first.sql);
}

describe('RoutinePointsDatasource', () => {
  describe('withLock', () => {
    it('SHOULD create the row AND lock it FOR UPDATE before the work runs', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.withLock('f1', async () => {
        order.push('work');
      });

      expect(order).toEqual(['transaction', 'upsert', 'query', 'work']);
      expect(spies.settingsUpsert).toHaveBeenCalledWith({
        create: { family_id: 'f1' },
        update: {},
        where: { family_id: 'f1' },
      });
      expect(spies.queryRaw.mock.calls[0][0].join('?')).toContain('FOR UPDATE');
    });
  });

  describe('unit', () => {
    it('SHOULD read the three sums of a member in ONE statement', async () => {
      const datasource = await setup();

      spies.queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ earned: 340, reserved: 120, spent: 50 }]);
      const totals = await datasource.withLock('f1', async (unit) => unit.availableOf('f1', 'u1'));

      expect(totals).toEqual({ earned: 340, reserved: 120, spent: 50 });
      expect(spies.queryRaw).toHaveBeenCalledTimes(2);
    });

    it('SHOULD answer false the second time the month is marked reached', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      spies.executeRaw.mockResolvedValueOnce(1).mockResolvedValueOnce(0);

      const results = await datasource.withLock('f1', async (unit) => [
        await unit.markGoalReached('f1', '2026-12'),
        await unit.markGoalReached('f1', '2026-12'),
      ]);

      expect(results).toEqual([true, false]);
      expect(sqlText(spies.executeRaw.mock.calls[0])).toContain('IS DISTINCT FROM');
    });

    it('SHOULD store who turned it on only when turning on AND keep the columns when turning off', async () => {
      const datasource = await setup();
      const at = new Date('2027-01-02T00:00:00.000Z');

      spies.queryRaw.mockResolvedValue([]);
      await datasource.withLock('f1', async (unit) => {
        await unit.setEnabled('f1', true, 'u1', at);
        await unit.setEnabled('f1', false, 'u1', at);
      });

      expect(spies.settingsUpdate.mock.calls[0][0].data).toEqual({
        enabled: true,
        enabled_at: at,
        enabled_by_id: 'u1',
      });
      expect(spies.settingsUpdate.mock.calls[1][0].data).toEqual({ enabled: false });
    });

    it('SHOULD create a redemption as REQUESTED with its snapshots', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.withLock('f1', async (unit) =>
        unit.createRedemption({
          familyId: 'f1',
          note: null,
          points: 120,
          requestedById: 'u1',
          requestedByName: 'Ana',
          rewardId: 'w1',
          rewardName: 'Breakfast',
        }),
      );

      expect(spies.redemptionCreate.mock.calls[0][0].data).toMatchObject({
        points: 120,
        requested_by_name: 'Ana',
        reward_name: 'Breakfast',
        status: RoutineRedemptionStatus.REQUESTED,
      });
    });
  });

  describe('reads', () => {
    it('SHOULD read the marks of the overview with ONE GROUPING SETS statement', async () => {
      const datasource = await setup();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.readMarksTotals({ familyId: 'f1', month: '2026-12', months: ['2026-12'] });

      expect(spies.queryRaw).toHaveBeenCalledTimes(1);
      expect(sqlText(spies.queryRaw.mock.calls[0])).toContain('GROUPING SETS');
    });

    it('SHOULD read the home points in ONE statement AND nothing without families', async () => {
      const datasource = await setup();

      await expect(
        datasource.readHomePoints({ familyIds: [], month: '2026-12', userId: 'u1' }),
      ).resolves.toEqual([]);
      expect(spies.queryRaw).not.toHaveBeenCalled();

      spies.queryRaw.mockResolvedValue([]);
      await datasource.readHomePoints({ familyIds: ['f1'], month: '2026-12', userId: 'u1' });

      expect(spies.queryRaw).toHaveBeenCalledTimes(1);
    });

    it('SHOULD group the redemption sums by requester AND status in ONE call', async () => {
      const datasource = await setup();

      spies.redemptionGroupBy.mockResolvedValue([
        { _sum: { points: 120 }, requested_by_id: 'u1', status: 'REQUESTED' },
      ]);

      await expect(datasource.readRedemptionSums('f1')).resolves.toEqual([
        { points: 120, requested_by_id: 'u1', status: 'REQUESTED' },
      ]);
      expect(spies.redemptionGroupBy).toHaveBeenCalledTimes(1);
    });

    it('SHOULD cancel the open requests of a member as MEMBER_LEFT AND delete the open ones of a user', async () => {
      const datasource = await setup();
      const at = new Date('2027-01-02T00:00:00.000Z');

      spies.redemptionUpdateMany.mockResolvedValue({ count: 2 });
      spies.redemptionDeleteMany.mockResolvedValue({ count: 1 });

      await expect(datasource.cancelOpenByMember('f1', 'u1', at)).resolves.toBe(2);
      expect(spies.redemptionUpdateMany.mock.calls[0][0]).toMatchObject({
        data: { resolution: 'MEMBER_LEFT', resolved_at: at, status: 'CANCELLED' },
        where: { family_id: 'f1', requested_by_id: 'u1', status: 'REQUESTED' },
      });
      await expect(datasource.deleteOpenByUser('u1')).resolves.toBe(1);
    });

    it('SHOULD purge redemptions, rewards AND settings of a family', async () => {
      const datasource = await setup();

      await datasource.deleteByFamily('f1');

      expect(spies.redemptionDeleteMany).toHaveBeenCalledWith({ where: { family_id: 'f1' } });
      expect(spies.rewardDeleteMany).toHaveBeenCalledWith({ where: { family_id: 'f1' } });
      expect(spies.settingsDeleteMany).toHaveBeenCalledWith({ where: { family_id: 'f1' } });
    });

    it('SHOULD read no settings without family ids', async () => {
      const datasource = await setup();

      await expect(datasource.findSettingsByFamilies([])).resolves.toEqual([]);
      expect(spies.settingsFindMany).not.toHaveBeenCalled();
    });
  });
});
