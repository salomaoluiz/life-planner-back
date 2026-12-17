import { InvestmentReinvestmentTotalsSource } from './investment-reinvestment-totals.source';

const getTotals = { execute: jest.fn() };
const source = new InvestmentReinvestmentTotalsSource(getTotals as never);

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
