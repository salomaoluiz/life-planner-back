import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  currencyRepositorySpies,
  walletFixture,
} from '@travel/domain/entity/mocks/currency.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { GetTripClosingBaseUseCase } from '../GetTripClosingBaseUseCase';
import { SetTripClosingPreferenceUseCase } from '../SetTripClosingPreferenceUseCase';
import { SetTripWalletLeftoverKeptUseCase } from '../SetTripWalletLeftoverKeptUseCase';
import { SyncTripClosedUseCase } from '../SyncTripClosedUseCase';

const trips = tripRepositorySpies();
const currency = currencyRepositorySpies();
const closing = { getIofBp: jest.fn(), setIofBp: jest.fn(), syncClosedAt: jest.fn() };
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as UnprocessableEntityException).getResponse();
  }

  return null;
}

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(
    tripFixture({ endDate: '2027-04-20', status: TripStatus.IN_PROGRESS }),
  );
});

describe('GetTripClosingBaseUseCase', () => {
  const useCase = new GetTripClosingBaseUseCase(
    trips as never,
    currency as never,
    closing as never,
  );
  const input = { accessibleOwners: owners, id: 'trip-1', userId: 'user-1' };

  it('SHOULD answer the base on the last day with the wallets and the remembered IOF', async () => {
    currency.findWallets.mockResolvedValue([walletFixture()]);
    closing.getIofBp.mockResolvedValue(438);

    await expect(useCase.execute({ ...input, today: '2027-04-20' })).resolves.toMatchObject({
      iofBp: 438,
      readOnly: false,
      trip: { closingAvailable: true },
      wallets: [{ accountId: 'wallet-1' }],
    });
  });

  it('SHOULD refuse before the last day AND for a cancelled trip as read only', async () => {
    expect(await codeOf(useCase.execute({ ...input, today: '2027-04-19' }))).toMatchObject({
      code: 'TRIP_CLOSING_NOT_AVAILABLE',
    });

    trips.findById.mockResolvedValue(tripFixture({ status: TripStatus.DONE }));
    currency.findWallets.mockResolvedValue([]);
    closing.getIofBp.mockResolvedValue(350);

    await expect(useCase.execute({ ...input, today: '2027-04-01' })).resolves.toMatchObject({
      readOnly: false,
    });
  });

  it('SHOULD answer 404 for a trip the user cannot read', async () => {
    await expect(
      useCase.execute({ ...input, accessibleOwners: [], today: '2027-04-20' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('SetTripWalletLeftoverKeptUseCase', () => {
  const useCase = new SetTripWalletLeftoverKeptUseCase(trips as never, currency as never);
  const input = { accessibleOwners: owners, accountId: 'wallet-1', id: 'trip-1', userId: 'user-1' };

  beforeEach(() => {
    trips.findById.mockResolvedValue(tripFixture({ currency: 'USD' }));
  });

  it('SHOULD keep and bring back the leftover', async () => {
    currency.setLeftoverKept.mockResolvedValue(walletFixture());

    await useCase.execute({ ...input, kept: true });
    await useCase.execute({ ...input, kept: false });

    expect(currency.setLeftoverKept).toHaveBeenNthCalledWith(1, 'trip-1', 'wallet-1', 'user-1');
    expect(currency.setLeftoverKept).toHaveBeenNthCalledWith(2, 'trip-1', 'wallet-1', null);
  });

  it('SHOULD refuse an account that is not a wallet', async () => {
    currency.setLeftoverKept.mockResolvedValue(null);

    expect(await codeOf(useCase.execute({ ...input, kept: true }))).toMatchObject({
      code: 'WALLET_NOT_FOUND',
    });
  });
});

describe('SetTripClosingPreferenceUseCase', () => {
  it('SHOULD store the IOF of the user', async () => {
    await new SetTripClosingPreferenceUseCase(closing as never).execute({
      iofBp: 438,
      userId: 'user-1',
    });

    expect(closing.setIofBp).toHaveBeenCalledWith('user-1', 438);
  });
});

describe('SyncTripClosedUseCase', () => {
  const useCase = new SyncTripClosedUseCase(closing as never);

  it('SHOULD close a DONE trip with nothing pending AND reopen otherwise', async () => {
    closing.syncClosedAt.mockResolvedValue(null);

    await useCase.execute({ pendingTotal: 0, status: TripStatus.DONE, tripId: 't' });
    await useCase.execute({ pendingTotal: 2, status: TripStatus.DONE, tripId: 't' });

    expect(closing.syncClosedAt).toHaveBeenNthCalledWith(1, 't', true);
    expect(closing.syncClosedAt).toHaveBeenNthCalledWith(2, 't', false);
  });
});
