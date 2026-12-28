import { InvestmentReinvestmentTotalsSource } from './investment-reinvestment-totals.source';

const getTotals = { execute: jest.fn() };
const getPlanned = { execute: jest.fn() };
const source = new InvestmentReinvestmentTotalsSource(getTotals as never, getPlanned as never);

beforeEach(() => jest.resetAllMocks());

it('SHOULD delegate finance totals to the investment use case (spec 165 FR 11)', async () => {
  const totals = [{ missingFxCount: 0, month: '2026-12', totalCents: 28000 }];

  getTotals.execute.mockResolvedValue(totals);

  await expect(
    source.getTotals({ months: ['2026-12'], owner: 'USER' as never, ownerId: 'user-1' }),
  ).resolves.toEqual(totals);
  expect(getTotals.execute).toHaveBeenCalledWith({
    months: ['2026-12'],
    owner: 'USER',
    ownerId: 'user-1',
  });
});

it('SHOULD delegate the planned totals to the planned incomes use case AND leave getTotals alone (spec 172 FR 6)', async () => {
  const totals = [{ missingFxCount: 0, month: '2027-01', totalCents: 29500 }];

  getPlanned.execute.mockResolvedValue(totals);

  await expect(
    source.getPlannedTotals({
      months: ['2027-01'],
      owner: 'USER' as never,
      ownerId: 'user-1',
      today: '2026-12-23',
    }),
  ).resolves.toEqual(totals);
  expect(getPlanned.execute).toHaveBeenCalledWith({
    months: ['2027-01'],
    owner: 'USER',
    ownerId: 'user-1',
    today: '2026-12-23',
  });
  expect(getTotals.execute).not.toHaveBeenCalled();
});
