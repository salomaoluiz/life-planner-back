import { RecurrenceStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { GetTransferSeriesUseCase } from './index';

const repository = { findById: jest.fn() };
const transfers = { findSeriesTransfersFrom: jest.fn() };
const useCase = new GetTransferSeriesUseCase(repository as never, transfers as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const series = {
  account: { id: 'acc-2', name: 'Checking' },
  currency: 'BRL',
  endDate: '2027-10-05',
  id: 'rec-1',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  startDate: '2026-12-05',
  status: RecurrenceStatus.ACTIVE,
  toAccount: { id: 'acc-1', name: 'Trip piggy bank' },
  toAccountId: 'acc-1',
  value: 60000,
};

beforeEach(() => {
  jest.resetAllMocks();
  repository.findById.mockResolvedValue(series);
  transfers.findSeriesTransfersFrom.mockResolvedValue([
    { dateOut: '2027-01-05', id: 't-jan', paid: false },
    { dateOut: '2026-12-05', id: 't-dec', paid: true },
    { dateOut: '2027-02-05', id: 't-feb', paid: false },
  ]);
});

describe('GetTransferSeriesUseCase', () => {
  it('SHOULD summarize a transfer series the caller can read', async () => {
    await expect(useCase.execute({ accessibleOwners: owners, id: 'rec-1' })).resolves.toMatchObject(
      {
        amount: 60000,
        dayOfMonth: 5,
        ended: false,
        fromAccountName: 'Checking',
        isTransfer: true,
        toAccountId: 'acc-1',
        toAccountName: 'Trip piggy bank',
      },
    );
  });

  it('SHOULD point at the next unpaid transfer of the series, else the latest, else none', async () => {
    async function run() {
      return useCase.execute({ accessibleOwners: owners, id: 'rec-1' });
    }

    await expect(run()).resolves.toMatchObject({ nextTransferId: 't-jan' });

    transfers.findSeriesTransfersFrom.mockResolvedValue([
      { dateOut: '2026-12-05', id: 't-dec', paid: true },
    ]);
    await expect(run()).resolves.toMatchObject({ nextTransferId: 't-dec' });

    transfers.findSeriesTransfersFrom.mockResolvedValue([]);
    await expect(run()).resolves.toMatchObject({ nextTransferId: null });
  });

  it('SHOULD flag an ended series AND an ordinary (non transfer) series', async () => {
    repository.findById.mockResolvedValue({
      ...series,
      account: null,
      status: RecurrenceStatus.ENDED,
      toAccount: null,
      toAccountId: null,
    });

    await expect(useCase.execute({ accessibleOwners: owners, id: 'rec-1' })).resolves.toMatchObject(
      {
        ended: true,
        fromAccountName: '',
        isTransfer: false,
        toAccountName: null,
      },
    );
  });

  it('SHOULD answer undefined WHEN missing or not readable', async () => {
    repository.findById.mockResolvedValueOnce(undefined);
    await expect(useCase.execute({ accessibleOwners: owners, id: 'x' })).resolves.toBeUndefined();

    await expect(
      useCase.execute({
        accessibleOwners: [{ owner: OwnerType.USER, ownerId: 'other' }],
        id: 'rec-1',
      }),
    ).resolves.toBeUndefined();
  });
});
