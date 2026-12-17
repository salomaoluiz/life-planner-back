import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

it('SHOULD sum the BRL received incomes per month with ONE grouped read AND no FX read', async () => {
  mocks.incomeRepository.findReceivedIncomeGroups.mockResolvedValue([
    { count: 1, currency: 'BRL', netAmount: 12000, paymentDate: '2026-12-10' },
    { count: 1, currency: 'BRL', netAmount: 16000, paymentDate: '2026-12-20' },
  ]);

  const totals = await setup.execute({
    months: ['2026-12'],
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });

  expect(mocks.incomeRepository.findReceivedIncomeGroups).toHaveBeenCalledWith({
    months: ['2026-12'],
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });
  expect(mocks.fxRates.execute).not.toHaveBeenCalled();
  expect(totals).toEqual([{ missingFxCount: 0, month: '2026-12', totalCents: 28000 }]);
});

it('AC4: converts a USD income at the stored close of its payment day AND counts missing rates (FR 11)', async () => {
  mocks.incomeRepository.findReceivedIncomeGroups.mockResolvedValue([
    { count: 2, currency: 'USD', netAmount: 1000, paymentDate: '2026-12-10' },
    { count: 3, currency: 'USD', netAmount: 1000, paymentDate: '2026-12-11' },
    { count: 1, currency: 'BRL', netAmount: 5000, paymentDate: '2026-12-12' },
  ]);
  mocks.fxRates.execute.mockResolvedValue([{ currency: 'USD', date: '2026-12-10', rate: '5.00' }]);

  const totals = await setup.execute({
    months: ['2026-12'],
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });

  expect(mocks.fxRates.execute).toHaveBeenCalledWith({
    needs: [
      { currency: 'USD', date: '2026-12-10' },
      { currency: 'USD', date: '2026-12-11' },
    ],
  });
  // 2 x US$ 10,00 x 5,00 = R$ 100,00 plus R$ 50,00; the three without a rate are skipped and counted.
  expect(totals).toEqual([{ missingFxCount: 3, month: '2026-12', totalCents: 15000 }]);
});

it('SHOULD return every requested month (zero when empty), sorted and deduplicated, ignoring other months', async () => {
  mocks.incomeRepository.findReceivedIncomeGroups.mockResolvedValue([
    { count: 1, currency: 'BRL', netAmount: 7000, paymentDate: '2026-11-15' },
    { count: 1, currency: 'BRL', netAmount: 9000, paymentDate: '2026-12-15' },
  ]);

  const totals = await setup.execute({
    months: ['2026-12', '2026-10', '2026-12'],
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });

  expect(mocks.incomeRepository.findReceivedIncomeGroups).toHaveBeenCalledWith({
    months: ['2026-10', '2026-12'],
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });
  expect(totals).toEqual([
    { missingFxCount: 0, month: '2026-10', totalCents: 0 },
    { missingFxCount: 0, month: '2026-12', totalCents: 9000 },
  ]);
});

it('SHOULD deduplicate the FX needs of the same currency and day', async () => {
  mocks.incomeRepository.findReceivedIncomeGroups.mockResolvedValue([
    { count: 1, currency: 'USD', netAmount: 1000, paymentDate: '2026-12-10' },
    { count: 1, currency: 'USD', netAmount: 2000, paymentDate: '2026-12-10' },
    { count: 1, currency: 'EUR', netAmount: 500, paymentDate: '2026-12-10' },
  ]);
  mocks.fxRates.execute.mockResolvedValue([
    { currency: 'USD', date: '2026-12-10', rate: '5.00' },
    { currency: 'EUR', date: '2026-12-10', rate: '6.00' },
  ]);

  const totals = await setup.execute({
    months: ['2026-12'],
    owner: OwnerType.USER,
    ownerId: 'user-1',
  });

  expect(mocks.fxRates.execute).toHaveBeenCalledWith({
    needs: [
      { currency: 'USD', date: '2026-12-10' },
      { currency: 'EUR', date: '2026-12-10' },
    ],
  });
  expect(totals[0].totalCents).toBe(1000 * 5 + 2000 * 5 + 500 * 6);
});
