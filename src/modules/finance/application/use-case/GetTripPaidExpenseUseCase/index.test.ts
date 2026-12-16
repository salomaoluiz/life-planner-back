import { tripRepositorySpies, tripRow } from '@finance/domain/entity/mocks/TripLink.fixture';
import { SystemCategoryKey, TransactionType } from '@finance/domain/enum';

import { GetTripPaidExpenseUseCase } from './index';

function setup(rows: ReturnType<typeof tripRow>[]) {
  const repository = tripRepositorySpies();

  repository.findRows.mockResolvedValue(rows);

  return { repository, useCase: new GetTripPaidExpenseUseCase(repository as never) };
}

describe('GetTripPaidExpenseUseCase', () => {
  it('SHOULD sum only the paid rows, refunds subtracting, transfers and unpaid out (spec 161 FR 9)', async () => {
    const { useCase } = setup([
      tripRow({ date: '2026-12-01', paid: true, value: 380000 }),
      tripRow({ date: '2026-12-02', paid: false, value: 50000 }),
      tripRow({ date: '2026-12-03', paid: true, projected: true, value: 70000 }),
      tripRow({ date: '2026-12-04', paid: true, type: TransactionType.INCOME, value: 10000 }),
      tripRow({
        date: '2026-12-05',
        paid: true,
        systemKey: SystemCategoryKey.TRANSFER_OUT,
        value: 99900,
      }),
      tripRow({ creditCardId: 'card-1', date: '2026-12-06', paid: null, value: 20000 }),
    ]);

    await expect(
      useCase.execute({ cutoffs: ['2026-12-03', '2026-12-31'], tripId: 'trip-1' }),
    ).resolves.toEqual({
      approxMissing: 0,
      paidByCutoff: { '2026-12-03': 380000, '2026-12-31': 390000 },
    });
  });

  it('SHOULD convert another currency by the stored rate and count a missing rate', async () => {
    const { useCase } = setup([
      tripRow({ currency: 'USD', date: '2026-12-01', paid: true, value: 1000 }),
      tripRow({ currency: 'EUR', date: '2026-12-01', paid: true, value: 1000 }),
    ]);
    const resolveRates = jest
      .fn()
      .mockResolvedValue([{ currency: 'USD', date: '2026-12-01', rate: '5.00' }]);
    const result = await useCase.execute({
      cutoffs: ['2026-12-31'],
      resolveRates,
      tripId: 'trip-1',
    });

    expect(resolveRates).toHaveBeenCalledTimes(1);
    expect(result.approxMissing).toBe(1);
    expect(result.paidByCutoff['2026-12-31']).toBeGreaterThan(0);
  });

  it('SHOULD value a wallet row at the wallet average AND leave the purchase fee out (spec 162)', async () => {
    const { useCase } = setup([
      tripRow({
        accountId: 'wallet-1',
        currency: 'USD',
        date: '2026-12-01',
        paid: true,
        value: 5000,
      }),
      tripRow({
        date: '2026-12-01',
        paid: true,
        systemKey: SystemCategoryKey.TRANSFER_FEE,
        transferId: 'tr-buy',
        value: 3000,
      }),
    ]);
    const resolveRates = jest.fn();
    const result = await useCase.execute({
      cutoffs: ['2026-12-31'],
      resolveRates,
      tripId: 'trip-1',
      wallet: { purchaseTransferIds: ['tr-buy'], walletRates: { 'wallet-1': '5.593333' } },
    });

    expect(resolveRates).not.toHaveBeenCalled();
    expect(result.paidByCutoff['2026-12-31']).toBe(27967);
  });
});
