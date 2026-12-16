import { AccountStatus } from '@finance/domain/enum';

import { GetAccountsSavingsValuesUseCase } from './index';

const repository = {
  findAccountsByIds: jest.fn(),
  findPaidInflows: jest.fn(),
  findPaidSumsFrom: jest.fn(),
};
const useCase = new GetAccountsSavingsValuesUseCase(repository as never);
const account = {
  currency: 'BRL',
  id: 'acc-1',
  ledgerBalance: 160000,
  name: 'Trip piggy bank',
  status: AccountStatus.ACTIVE,
  type: 'SAVINGS',
};

beforeEach(() => {
  jest.resetAllMocks();
  repository.findAccountsByIds.mockResolvedValue([account]);
  repository.findPaidInflows.mockResolvedValue([{ accountId: 'acc-1', amount: 45000 }]);
  repository.findPaidSumsFrom.mockResolvedValue([
    { accountId: 'acc-1', amount: 30000, date: '2026-12-05' },
    { accountId: 'acc-1', amount: -10000, date: '2026-11-20' },
  ]);
});

describe('GetAccountsSavingsValuesUseCase', () => {
  it('SHOULD read the balance of past days from the paid ledger minus the rows after them (spec 161 FR 8, 13)', async () => {
    const [result] = await useCase.execute({
      accountIds: ['acc-1'],
      dates: ['2026-12-11', '2026-11-30', '2026-10-31'],
      inflows: { from: '2026-12-01', to: '2026-12-11' },
      today: '2026-12-11',
    });

    expect(result.balances).toEqual({
      '2026-10-31': 160000 - 30000 + 10000,
      '2026-11-30': 160000 - 30000,
      '2026-12-11': 160000,
    });
    expect(result).toMatchObject({ archived: false, inflow: 45000, type: 'SAVINGS' });
    expect(repository.findPaidSumsFrom).toHaveBeenCalledWith({
      accountIds: ['acc-1'],
      from: '2026-11-01',
    });
    expect(repository.findPaidSumsFrom).toHaveBeenCalledTimes(1);
  });

  it('SHOULD skip the history read WHEN every date is today AND the inflow read WHEN not asked', async () => {
    repository.findAccountsByIds.mockResolvedValue([
      { ...account, status: AccountStatus.ARCHIVED },
    ]);

    const [result] = await useCase.execute({
      accountIds: ['acc-1', 'acc-1'],
      dates: ['2026-12-11'],
      inflows: null,
      today: '2026-12-11',
    });

    expect(repository.findPaidSumsFrom).not.toHaveBeenCalled();
    expect(repository.findPaidInflows).not.toHaveBeenCalled();
    expect(result).toMatchObject({ archived: true, inflow: 0 });
  });

  it('SHOULD return nothing without accounts', async () => {
    await expect(
      useCase.execute({ accountIds: [], dates: [], inflows: null, today: '2026-12-11' }),
    ).resolves.toEqual([]);
    expect(repository.findAccountsByIds).not.toHaveBeenCalled();
  });
});
