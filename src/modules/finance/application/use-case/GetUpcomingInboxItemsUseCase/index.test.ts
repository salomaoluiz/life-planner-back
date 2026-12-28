import { Test } from '@nestjs/testing';

import { FinancingStateService } from '@finance/application/service/FinancingState';
import { GoalStateService } from '@finance/application/service/GoalState';
import { RecurrenceUnit } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetUpcomingInboxItemsUseCase } from './index';
import { mocks, setup, statuses } from './index.mocks';

const base = { accessibleOwners: mocks.accessibleOwners, today: '2026-12-23' };

it('AC1: SHOULD compute the 12 financing installments, the goal months AND the reinvestment without storing anything', async () => {
  const result = await setup.execute(base);

  expect(result.from).toBe('2027-01');
  expect(result.to).toBe('2027-12');
  expect(result.items.filter((item) => item.source === 'FINANCING')).toHaveLength(12);
  expect(result.items.filter((item) => item.source === 'GOAL').map((item) => item.month)).toEqual([
    '2027-01',
    '2027-02',
    '2027-03',
    '2027-04',
    '2027-05',
    '2027-06',
  ]);
  expect(result.items.filter((item) => item.source === 'REINVESTMENT')).toHaveLength(2);
  expect(result.totals.count).toBe(result.items.length);
  expect(result.totals.amount).toBe(result.items.reduce((sum, item) => sum + item.amount, 0));
  expect(mocks.createInboxItem).not.toHaveBeenCalled();
  expect(mocks.financingStateService.sync).not.toHaveBeenCalled();
  expect(mocks.financingStateService.syncState).not.toHaveBeenCalled();
  expect(mocks.goalStateService.sync).not.toHaveBeenCalled();
  expect(mocks.goalStateService.syncState).not.toHaveBeenCalled();
});

it('SHOULD order the items by date, source and origin AND list the origins with name, count and next', async () => {
  const result = await setup.execute(base);
  const dates = result.items.map((item) => item.date);

  expect([...dates].sort()).toEqual(dates);
  expect(result.origins.map((origin) => origin.source).sort()).toEqual([
    'FINANCING',
    'GOAL',
    'REINVESTMENT',
  ]);

  const financing = result.origins.find((origin) => origin.source === 'FINANCING');

  expect(financing).toMatchObject({
    count: 12,
    current: { inboxItemId: null, month: '2026-12', state: 'NONE' },
    estimated: false,
    firstMonth: '2027-01',
    lastMonth: '2027-12',
    name: 'Car',
    originId: mocks.financing.id,
  });
  expect(financing?.next?.date).toBe('2027-01-05');
  expect(result.origins.find((origin) => origin.source === 'REINVESTMENT')).toMatchObject({
    estimated: true,
    name: null,
    originId: 'user-1',
  });
});

it('AC4: SHOULD sum fxMissingCount of the planned totals of the reinvestment', async () => {
  const result = await setup.execute({ ...base, source: 'REINVESTMENT' });

  expect(result.fxMissingCount).toBe(2);
  expect(mocks.totalsSource.getPlannedTotals).toHaveBeenCalledWith({
    months: expect.arrayContaining(['2027-01', '2027-12']),
    owner: OwnerType.USER,
    ownerId: 'user-1',
    today: '2026-12-23',
  });
});

it('AC5: SHOULD return nothing for an archived financing, a DONE goal AND disabled settings', async () => {
  mocks.financingRepository.findFinancingsByOwners.mockResolvedValue([
    Object.assign(Object.create(Object.getPrototypeOf(mocks.financing)), mocks.financing, {
      archivedAt: new Date('2026-12-01'),
    }),
  ]);
  mocks.goalStateService.load.mockResolvedValue([mocks.goalView({ state: 'DONE' })]);
  mocks.settingsRepository.findSettingsByOwners.mockResolvedValue([
    Object.assign(Object.create(Object.getPrototypeOf(mocks.settings)), mocks.settings, {
      enabled: false,
    }),
  ]);

  const result = await setup.execute(base);

  expect(result.items).toEqual([]);
  expect(result.totals.count).toBe(0);
  expect(result.origins).toEqual([]);
  expect(mocks.financingStateService.load).toHaveBeenCalledWith([], '2026-12-23');
  expect(mocks.totalsSource.getPlannedTotals).not.toHaveBeenCalled();
});

it('SHOULD skip a financing month paid ahead (AC7)', async () => {
  mocks.financingStateService.load.mockResolvedValue([
    mocks.financingState({
      schedule: {
        ...mocks.financingState().schedule,
        months: mocks
          .financingState()
          .schedule.months.map((row) =>
            row.month === '2027-03' ? { ...row, settled: true } : row,
          ),
      },
    }),
  ]);

  const result = await setup.execute({ ...base, source: 'FINANCING' });

  expect(result.items).toHaveLength(11);
  expect(result.items.some((item) => item.month === '2027-03')).toBe(false);
});

it('AC8: SHOULD subtract the transfer series into the source account from the goal months', async () => {
  const base1 = await setup.execute({ ...base, source: 'GOAL' });

  mocks.recurrenceRepository.findActiveTransferSeriesInto.mockResolvedValue([
    {
      amount: 10000,
      amountIn: null,
      endDate: null,
      firstNumber: 1,
      frequency: { interval: 1, unit: RecurrenceUnit.MONTH },
      lastGeneratedNumber: 0,
      skippedNumbers: [],
      startDate: '2026-12-01',
      toAccountId: 'account-savings',
    },
  ]);

  const result = await setup.execute({ ...base, source: 'GOAL' });

  expect(result.items[0].amount).toBe(base1.items[0].amount - 10000);
  expect(mocks.recurrenceRepository.findActiveTransferSeriesInto).toHaveBeenLastCalledWith(
    [mocks.personal, mocks.family],
    ['account-savings'],
  );
});

it('SHOULD report the current month state of each origin (OPEN, RECORDED, DISCARDED)', async () => {
  mocks.financingStateService.load.mockResolvedValue([
    mocks.financingState({
      item: mocks.inboxItem({ id: 'open-item', status: statuses.OPEN }),
    }),
  ]);
  mocks.goalStateService.load.mockResolvedValue([
    mocks.goalView({
      item: mocks.inboxItem({ id: 'g', status: statuses.DISCARDED }),
      skipped: true,
    }),
  ]);
  mocks.inboxRepository.findReinvestmentItems.mockResolvedValue([
    mocks.inboxItem({ id: 'r', ownerId: 'user-1', status: statuses.RECORDED }),
  ]);

  const result = await setup.execute(base);
  function stateOf(source: string) {
    return result.origins.find((origin) => origin.source === source)?.current;
  }

  expect(stateOf('FINANCING')).toEqual({
    inboxItemId: 'open-item',
    month: '2026-12',
    state: 'OPEN',
  });
  expect(stateOf('GOAL')).toMatchObject({ state: 'DISCARDED' });
  expect(stateOf('REINVESTMENT')).toMatchObject({ state: 'RECORDED' });
});

it('SHOULD keep an origin that only has an open real item (no upcoming month)', async () => {
  mocks.financingState();
  mocks.financingStateService.load.mockResolvedValue([
    mocks.financingState({
      item: mocks.inboxItem({ id: 'open-item', status: statuses.OPEN }),
      schedule: { ...mocks.financingState().schedule, months: [] },
    }),
  ]);

  const result = await setup.execute({ ...base, source: 'FINANCING' });

  expect(result.items).toEqual([]);
  expect(result.origins).toHaveLength(1);
  expect(result.origins[0]).toMatchObject({ count: 0, firstMonth: null, next: null });
});

it('SHOULD filter by source AND originId AND not read the other kinds', async () => {
  const result = await setup.execute({ ...base, originId: mocks.goal.id, source: 'GOAL' });

  expect(
    result.items.every((item) => item.source === 'GOAL' && item.originId === mocks.goal.id),
  ).toBe(true);
  expect(result.totals.bySource).toEqual({
    FINANCING: 0,
    GOAL: result.totals.amount,
    REINVESTMENT: 0,
  });
  expect(mocks.financingRepository.findFinancingsByOwners).not.toHaveBeenCalled();
  expect(mocks.settingsRepository.findSettingsByOwners).not.toHaveBeenCalled();
});

it('SHOULD limit the horizon to `months`', async () => {
  const result = await setup.execute({ ...base, months: 3 });

  expect(result.to).toBe('2027-03');
  expect(Math.max(...result.items.map((item) => Number(item.month.slice(5))))).toBe(3);
  expect(result.totals.byMonth).toHaveLength(3);
});

it('AC14: SHOULD skip archived families on "All" AND answer empty for a foreign owner id', async () => {
  await setup.execute(base);

  expect(mocks.financingRepository.findFinancingsByOwners).toHaveBeenCalledWith([
    mocks.personal,
    mocks.family,
  ]);

  const empty = await setup.execute({ ...base, ownerIds: ['unknown'] });

  expect(empty.items).toEqual([]);
  expect(empty.origins).toEqual([]);
  expect(empty.from).toBe('2027-01');
});

it('SHOULD read a fixed number of repository calls whatever the number of origins', async () => {
  await setup.execute(base);

  function calls() {
    return [
      mocks.financingRepository.findFinancingsByOwners.mock.calls.length,
      mocks.goalRepository.findGoalsByOwners.mock.calls.length,
      mocks.settingsRepository.findSettingsByOwners.mock.calls.length,
      mocks.recurrenceRepository.findActiveTransferSeriesInto.mock.calls.length,
      mocks.inboxRepository.findReinvestmentItems.mock.calls.length,
      mocks.financingStateService.load.mock.calls.length,
      mocks.goalStateService.load.mock.calls.length,
    ];
  }

  expect(calls()).toEqual([1, 1, 1, 1, 1, 1, 1]);
});

it('SHOULD read zero for the reinvestment when no totals source is bound', async () => {
  const module = await Test.createTestingModule({
    providers: [
      GetUpcomingInboxItemsUseCase,
      { provide: 'IFinanceFinancingRepository', useValue: mocks.financingRepository },
      { provide: 'IFinanceGoalRepository', useValue: mocks.goalRepository },
      { provide: 'IFinanceInboxRepository', useValue: mocks.inboxRepository },
      { provide: 'IFinanceRecurrenceRepository', useValue: mocks.recurrenceRepository },
      { provide: 'IReinvestmentSettingsRepository', useValue: mocks.settingsRepository },
      {
        provide: FinancingStateService,
        useValue: mocks.financingStateService,
      },
      {
        provide: GoalStateService,
        useValue: mocks.goalStateService,
      },
    ],
  }).compile();
  const result = await module
    .get(GetUpcomingInboxItemsUseCase)
    .execute({ ...base, source: 'REINVESTMENT' });

  expect(result.items).toEqual([]);
  expect(result.fxMissingCount).toBe(0);
});
