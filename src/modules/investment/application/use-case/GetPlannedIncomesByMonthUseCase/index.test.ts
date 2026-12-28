import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

const base = { months: ['2027-01'], owner: OwnerType.USER, ownerId: 'user-1', today: '2026-12-23' };

function projected(overrides: Record<string, unknown> = {}) {
  return {
    accountId: null,
    assetId: 'asset-1',
    assetLabel: 'ABCD3',
    categoryId: null,
    currency: 'BRL',
    exDate: '2027-01-05',
    netAmount: 28000,
    number: 1,
    paymentDate: '2027-01-15',
    quantity: '10',
    seriesId: 'series-1',
    type: 'DIVIDEND',
    withFinance: true,
    ...overrides,
  };
}

it('AC4: SHOULD sum planned incomes, series projections AND pending suggestions of a month', async () => {
  mocks.incomeRepository.findPlannedIncomeGroups.mockResolvedValue([
    { count: 2, currency: 'BRL', netAmount: 1000, paymentDate: '2027-01-10' },
  ]);
  mocks.projections.execute.mockResolvedValue([projected()]);
  mocks.incomeRepository.findPendingSuggestionEstimates.mockResolvedValue([
    { amountPerUnit: '0.15000000', currency: 'BRL', paymentDate: '2027-01-20', quantity: '10' },
  ]);

  expect(await setup.execute(base)).toEqual([
    // 2 x R$ 10,00 + R$ 280,00 + 10 x R$ 0,15 = R$ 301,50
    { missingFxCount: 0, month: '2027-01', totalCents: 2000 + 28000 + 150 },
  ]);
});

it('SHOULD read each source ONCE for all months (fixed repository call count)', async () => {
  await setup.execute({ ...base, months: ['2027-03', '2027-01', '2027-03', '2027-02'] });

  expect(mocks.incomeRepository.findPlannedIncomeGroups).toHaveBeenCalledTimes(1);
  expect(mocks.incomeRepository.findPlannedIncomeGroups).toHaveBeenCalledWith({
    months: ['2027-01', '2027-02', '2027-03'],
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });
  expect(mocks.incomeRepository.findPendingSuggestionEstimates).toHaveBeenCalledTimes(1);
  expect(mocks.projections.execute).toHaveBeenCalledTimes(1);
  expect(mocks.projections.execute).toHaveBeenCalledWith({
    accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'user-1' }],
    from: '2027-01-01',
    ownerIds: ['user-1'],
    to: '2027-03-31',
    today: '2026-12-23',
  });
  expect(mocks.fxRates.execute).not.toHaveBeenCalled();
});

it('SHOULD return zero for months without incomes AND ignore amounts out of the requested months', async () => {
  mocks.projections.execute.mockResolvedValue([projected({ paymentDate: '2027-05-10' })]);

  expect(await setup.execute({ ...base, months: ['2027-02', '2027-01'] })).toEqual([
    { missingFxCount: 0, month: '2027-01', totalCents: 0 },
    { missingFxCount: 0, month: '2027-02', totalCents: 0 },
  ]);
});

it('SHOULD convert a USD amount with the latest rate in ONE batch AND count the ones without rate', async () => {
  mocks.incomeRepository.findPlannedIncomeGroups.mockResolvedValue([
    { count: 1, currency: 'USD', netAmount: 1000, paymentDate: '2027-01-10' },
    { count: 1, currency: 'EUR', netAmount: 1000, paymentDate: '2027-01-11' },
  ]);
  mocks.fxRates.execute.mockResolvedValue([{ currency: 'USD', date: '2026-12-23', rate: '5.00' }]);

  expect(await setup.execute(base)).toEqual([
    { missingFxCount: 1, month: '2027-01', totalCents: 5000 },
  ]);
  expect(mocks.fxRates.execute).toHaveBeenCalledTimes(1);
  expect(mocks.fxRates.execute).toHaveBeenCalledWith({
    needs: [
      { currency: 'USD', date: '2026-12-23' },
      { currency: 'EUR', date: '2026-12-23' },
    ],
  });
});

it('SHOULD estimate a suggestion as quantity x amount per unit, gross, in a foreign currency too', async () => {
  mocks.incomeRepository.findPendingSuggestionEstimates.mockResolvedValue([
    { amountPerUnit: '0.50000000', currency: 'USD', paymentDate: '2027-01-20', quantity: '4.5' },
  ]);
  mocks.fxRates.execute.mockResolvedValue([{ currency: 'USD', date: '2026-12-23', rate: '5.00' }]);

  // 4,5 x US$ 0,50 = US$ 2,25 -> R$ 11,25
  expect(await setup.execute(base)).toEqual([
    { missingFxCount: 0, month: '2027-01', totalCents: 1125 },
  ]);
});
