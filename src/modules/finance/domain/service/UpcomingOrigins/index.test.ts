import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import {
  buildFinancing,
  buildFixedFinancing,
} from '@finance/domain/entity/mocks/FinancingEntity.fixture';
import { buildGoal, buildGoalSource } from '@finance/domain/entity/mocks/GoalEntity.fixture';
import { FinanceInboxKind, RecurrenceUnit } from '@finance/domain/enum';
import { computeSchedule } from '@finance/domain/service/FinancingSchedule';
import { horizonMonths } from '@finance/domain/service/UpcomingInbox';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  financingUpcoming,
  goalUpcoming,
  GoalUpcomingView,
  reinvestmentUpcoming,
  transferOccurrencesByMonth,
  TransferSeriesRule,
} from './index';

const horizon = horizonMonths('2026-12-23');

function financingItems(
  financing = buildFinancing(),
  payments: { amount: number; month: string }[] = [],
) {
  return financingUpcoming({
    currentMonth: '2026-12',
    financing,
    horizon,
    locale: 'pt-BR',
    schedule: scheduleOf(financing, payments),
  });
}
function scheduleOf(
  financing: ReturnType<typeof buildFinancing>,
  payments: { amount: number; month: string }[] = [],
) {
  return computeSchedule({
    currentMonth: '2026-12',
    events: [],
    financing: {
      feesTotal: 0,
      installmentAmount: financing.installmentAmount,
      installments: financing.installments,
      mode: financing.amortizationMode,
      principal: financing.principal,
      rateUnit: financing.rateUnit,
      rateValue: financing.rateValue,
      startMonth: financing.startMonth,
      termKind: financing.termKind,
    },
    payments,
  });
}
const goalView: GoalUpcomingView = {
  currentMonth: '2026-12',
  needed: 30000,
  saved: 90000,
  savedAtStart: 60000,
  skipped: false,
  state: 'ON_TRACK',
};
const accountDestination = {
  assetId: null,
  kind: FinanceInboxKind.TRANSFER,
  toAccountId: 'account-savings',
};

describe('financingUpcoming', () => {
  it('SHOULD list the 12 installments of the horizon equal to the schedule', () => {
    const financing = buildFinancing();
    const schedule = scheduleOf(financing);
    const items = financingItems(financing);

    expect(items).toHaveLength(12);
    expect(items.map((entry) => entry.month)).toEqual(horizon);
    expect(items.map((entry) => entry.amount)).toEqual(
      schedule.months.slice(0, 12).map((row) => row.installment),
    );
    expect(items[0]).toMatchObject({
      accountId: 'account-1',
      categoryId: 'category-1',
      date: '2027-01-05',
      description: 'Car · parcela 1 de 25',
      estimated: false,
      key: `FINANCING:${financing.id}:2027-01`,
      kind: FinanceInboxKind.EXPENSE,
      source: 'FINANCING',
    });
    expect(items[0].financing).toEqual({
      amortization: schedule.months[0].amortization,
      fees: schedule.months[0].fees,
      interest: schedule.months[0].interest,
    });
  });

  it('SHOULD clamp the 31st to the last day of a short month', () => {
    const items = financingItems(buildFinancing({ paymentDay: 31 }));

    expect(items.find((entry) => entry.month === '2027-02')?.date).toBe('2027-02-28');
  });

  it('SHOULD skip a month paid ahead', () => {
    const items = financingItems(buildFinancing(), [{ amount: 100, month: '2027-02' }]);

    expect(items).toHaveLength(11);
    expect(items.some((entry) => entry.month === '2027-02')).toBe(false);
  });

  it('SHOULD stop at the last installment of a short financing', () => {
    const items = financingItems(buildFinancing({ installments: 5 }));

    expect(items.map((entry) => entry.month)).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
      '2027-04',
      '2027-05',
    ]);
  });

  it('SHOULD return nothing for an archived financing', () => {
    expect(financingItems(buildFinancing({ archivedAt: new Date('2026-12-01') }))).toEqual([]);
  });

  it('SHOULD return nothing for a financing paid off before the current month', () => {
    const financing = buildFinancing();
    const schedule = { ...scheduleOf(financing), paidOffMonth: '2026-11' };

    expect(
      financingUpcoming({ currentMonth: '2026-12', financing, horizon, locale: 'en-US', schedule }),
    ).toEqual([]);
  });

  it('SHOULD follow the schedule of a fixed installment financing', () => {
    const financing = buildFixedFinancing({ startMonth: '2026-06' });
    const schedule = scheduleOf(financing);
    const items = financingItems(financing);

    expect(items.map((entry) => entry.amount)).toEqual(
      schedule.months.filter((row) => horizon.includes(row.month)).map((row) => row.installment),
    );
    expect(items.length).toBe(12);
  });

  it('SHOULD describe in English with the en-US locale', () => {
    const financing = buildFinancing();
    const [first] = financingUpcoming({
      currentMonth: '2026-12',
      financing,
      horizon,
      locale: 'en-US',
      schedule: scheduleOf(financing),
    });

    expect(first.description).toBe('Car · installment 1 of 25');
  });
});

describe('goalUpcoming', () => {
  it('SHOULD list the months after the current one up to the deadline', () => {
    const items = goalUpcoming({
      destination: accountDestination,
      goal: buildGoal({ deadlineMonth: '2027-11', target: 300000 }),
      horizon,
      locale: 'pt-BR',
      transferByMonth: new Map(),
      view: goalView,
    });

    expect(items.map((entry) => entry.month)).toEqual(horizon.slice(0, 11));
    expect(items.some((entry) => entry.month === '2027-12')).toBe(false);
    expect(items[0]).toMatchObject({
      accountId: 'account-origin',
      date: '2027-01-01',
      description: 'Guardar para Printer',
      key: 'GOAL:goal-1:2027-01',
      kind: FinanceInboxKind.TRANSFER,
      source: 'GOAL',
      toAccountId: 'account-savings',
    });
    expect(items.reduce((sum, entry) => sum + entry.amount, 0)).toBe(300000 - 90000);
  });

  it('SHOULD lower the amounts when the saved value is above the plan', () => {
    const base = goalUpcoming({
      destination: accountDestination,
      goal: buildGoal({ deadlineMonth: '2027-11' }),
      horizon,
      locale: 'pt-BR',
      transferByMonth: new Map(),
      view: goalView,
    });
    const ahead = goalUpcoming({
      destination: accountDestination,
      goal: buildGoal({ deadlineMonth: '2027-11' }),
      horizon,
      locale: 'pt-BR',
      transferByMonth: new Map(),
      view: { ...goalView, saved: 150000 },
    });

    expect(ahead[0].amount).toBeLessThan(base[0].amount);
  });

  it('SHOULD spread a skipped current month over the next ones', () => {
    const goal = buildGoal({ deadlineMonth: '2027-06', target: 300000 });
    const kept = goalUpcoming({
      destination: accountDestination,
      goal,
      horizon,
      locale: 'pt-BR',
      transferByMonth: new Map(),
      view: { ...goalView, saved: 70000 },
    });
    const skipped = goalUpcoming({
      destination: accountDestination,
      goal,
      horizon,
      locale: 'pt-BR',
      transferByMonth: new Map(),
      view: { ...goalView, saved: 70000, skipped: true },
    });

    expect(skipped.reduce((sum, entry) => sum + entry.amount, 0)).toBe(
      kept.reduce((sum, entry) => sum + entry.amount, 0) + 20000,
    );
  });

  it('SHOULD subtract the transfer series AND drop a month that is fully covered', () => {
    const goal = buildGoal({ deadlineMonth: '2027-06', target: 300000 });
    const base = goalUpcoming({
      destination: accountDestination,
      goal,
      horizon,
      locale: 'pt-BR',
      transferByMonth: new Map(),
      view: goalView,
    });
    const items = goalUpcoming({
      destination: accountDestination,
      goal,
      horizon,
      locale: 'pt-BR',
      transferByMonth: new Map([
        ['2027-01', 10000],
        ['2027-02', 999999],
      ]),
      view: goalView,
    });

    expect(items.find((entry) => entry.month === '2027-01')?.amount).toBe(base[0].amount - 10000);
    expect(items.some((entry) => entry.month === '2027-02')).toBe(false);
  });

  it('SHOULD target the asset of a CONTRIBUTION goal', () => {
    const items = goalUpcoming({
      destination: { assetId: 'asset-1', kind: FinanceInboxKind.CONTRIBUTION, toAccountId: null },
      goal: buildGoal({
        sources: [buildGoalSource({ accountId: null, assetId: 'asset-1', kind: 'ASSET' })],
      }),
      horizon,
      locale: 'en-US',
      transferByMonth: new Map(),
      view: goalView,
    });

    expect(items[0]).toMatchObject({
      assetId: 'asset-1',
      description: 'Save for Printer',
      kind: FinanceInboxKind.CONTRIBUTION,
      toAccountId: null,
    });
  });

  it.each(['DONE', 'NO_SOURCE', 'OVERDUE'] as const)('SHOULD return nothing when %s', (state) => {
    expect(
      goalUpcoming({
        destination: accountDestination,
        goal: buildGoal(),
        horizon,
        locale: 'pt-BR',
        transferByMonth: new Map(),
        view: { ...goalView, state },
      }),
    ).toEqual([]);
  });

  it('SHOULD return nothing for an archived goal OR without destination', () => {
    expect(
      goalUpcoming({
        destination: accountDestination,
        goal: buildGoal({ archivedAt: new Date('2026-12-02') }),
        horizon,
        locale: 'pt-BR',
        transferByMonth: new Map(),
        view: goalView,
      }),
    ).toEqual([]);
    expect(
      goalUpcoming({
        destination: null,
        goal: buildGoal(),
        horizon,
        locale: 'pt-BR',
        transferByMonth: new Map(),
        view: goalView,
      }),
    ).toEqual([]);
  });
});

describe('reinvestmentUpcoming', () => {
  const settings = new InvestmentReinvestmentSettingsEntity({
    accountId: 'account-1',
    categoryId: 'category-1',
    enabled: true,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    updatedAt: new Date('2026-12-01'),
  });

  it('SHOULD round the planned incomes up to R$ 50 AND flag them as estimated', () => {
    const items = reinvestmentUpcoming({
      horizon,
      locale: 'pt-BR',
      plannedByMonth: new Map([
        ['2027-01', 29500],
        ['2027-02', 5000],
      ]),
      settings,
    });

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      accountId: 'account-1',
      amount: 30000,
      categoryId: 'category-1',
      date: '2027-01-31',
      description: 'Reinvestimento jan/2027',
      estimated: true,
      key: 'REINVESTMENT:user-1:2027-01',
      kind: FinanceInboxKind.EXPENSE,
      originId: 'user-1',
    });
    expect(items[1].amount).toBe(5000);
  });

  it('SHOULD skip a month without incomes', () => {
    expect(
      reinvestmentUpcoming({
        horizon,
        locale: 'en-US',
        plannedByMonth: new Map([['2027-03', 0]]),
        settings,
      }),
    ).toEqual([]);
  });

  it('SHOULD return nothing when the settings are disabled', () => {
    expect(
      reinvestmentUpcoming({
        horizon,
        locale: 'pt-BR',
        plannedByMonth: new Map([['2027-01', 10000]]),
        settings: new InvestmentReinvestmentSettingsEntity({ ...settings, enabled: false }),
      }),
    ).toEqual([]);
  });
});

describe('transferOccurrencesByMonth', () => {
  const rule: TransferSeriesRule = {
    amount: 100000,
    amountIn: null,
    endDate: null,
    firstNumber: 1,
    frequency: { interval: 1, unit: RecurrenceUnit.MONTH },
    lastGeneratedNumber: 3,
    skippedNumbers: [],
    startDate: '2026-10-05',
    toAccountId: 'account-savings',
  };

  it('SHOULD sum the occurrences of each month into the accounts', () => {
    const totals = transferOccurrencesByMonth(
      [rule, { ...rule, amount: 50000, amountIn: 20000 }],
      new Set(['account-savings']),
      horizon,
    );

    expect(totals.get('2027-01')).toBe(120000);
    expect(totals.get('2027-12')).toBe(120000);
    expect(totals.size).toBe(12);
  });

  it('SHOULD ignore other accounts, skipped numbers and rows already generated', () => {
    const totals = transferOccurrencesByMonth(
      [
        { ...rule, toAccountId: 'other' },
        { ...rule, skippedNumbers: [4] },
        { ...rule, lastGeneratedNumber: 6 },
      ],
      new Set(['account-savings']),
      horizon,
    );

    // k = 4 is Jan/2027: skipped by the second series AND generated for the third one.
    expect(totals.get('2027-01')).toBeUndefined();
    expect(totals.get('2027-02')).toBe(100000);
    expect(totals.get('2027-03')).toBe(100000);
    expect(totals.get('2027-04')).toBe(200000);
  });

  it('SHOULD respect the end date AND an empty horizon', () => {
    const ended = transferOccurrencesByMonth(
      [{ ...rule, endDate: '2027-02-28' }],
      new Set(['account-savings']),
      horizon,
    );

    expect([...ended.keys()]).toEqual(['2027-01', '2027-02']);
    expect(transferOccurrencesByMonth([rule], new Set(['account-savings']), []).size).toBe(0);
  });
});
