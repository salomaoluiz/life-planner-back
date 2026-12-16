import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  currencyRepositorySpies,
  planFixture,
  walletFixture,
} from '@travel/domain/entity/mocks/currency.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripStatus } from '@travel/domain/enum';

import { AssertTripWalletWritableUseCase } from '../AssertTripWalletWritableUseCase';
import { DeleteTripCurrencyPlanUseCase } from '../DeleteTripCurrencyPlanUseCase';
import { FindActiveFxAlertsUseCase } from '../FindActiveFxAlertsUseCase';
import { FindTripCurrencyPlansUseCase } from '../FindTripCurrencyPlansUseCase';
import { FindTripWalletMarksUseCase } from '../FindTripWalletMarksUseCase';
import { GetTripCurrencyUseCase } from '../GetTripCurrencyUseCase';
import { MarkFxAlertSentUseCase } from '../MarkFxAlertSentUseCase';
import { MarkTripWalletUseCase } from '../MarkTripWalletUseCase';
import { SetTripCurrencyPlanUseCase } from '../SetTripCurrencyPlanUseCase';
import { SetTripWalletOpeningRateUseCase } from '../SetTripWalletOpeningRateUseCase';
import { UnmarkTripWalletUseCase } from '../UnmarkTripWalletUseCase';

const trips = tripRepositorySpies();
const currency = currencyRepositorySpies();
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const base = { accessibleOwners: owners, id: 'trip-1' };
async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as UnprocessableEntityException).getResponse();
  }

  return null;
}
function usdTrip() {
  return tripFixture({ currency: 'USD' });
}

beforeEach(() => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(usdTrip());
});

describe('GetTripCurrencyUseCase', () => {
  const useCase = new GetTripCurrencyUseCase(trips as never, currency as never);

  it('SHOULD read the marks and the plan of a trip with currency', async () => {
    currency.findWallets.mockResolvedValue([walletFixture()]);
    currency.findPlan.mockResolvedValue(planFixture());

    await expect(useCase.execute(base)).resolves.toMatchObject({
      plan: { targetAmount: 150000 },
      readOnly: false,
      wallets: [{ accountId: 'wallet-1' }],
    });
  });

  it('SHOULD hide a plan stored in another currency AND flag a cancelled trip as read only', async () => {
    trips.findById.mockResolvedValue(
      tripFixture({ currency: 'EUR', status: TripStatus.CANCELLED }),
    );
    currency.findWallets.mockResolvedValue([]);
    currency.findPlan.mockResolvedValue(planFixture({ currency: 'USD' }));

    await expect(useCase.execute(base)).resolves.toMatchObject({ plan: null, readOnly: true });
  });

  it('SHOULD answer 422 TRIP_HAS_NO_CURRENCY without currency (or BRL) AND 404 for a stranger trip', async () => {
    trips.findById.mockResolvedValue(tripFixture({ currency: null }));
    await expect(codeOf(useCase.execute(base))).resolves.toMatchObject({
      code: 'TRIP_HAS_NO_CURRENCY',
    });

    trips.findById.mockResolvedValue(tripFixture({ currency: 'BRL' }));
    await expect(codeOf(useCase.execute(base))).resolves.toMatchObject({
      code: 'TRIP_HAS_NO_CURRENCY',
    });

    trips.findById.mockResolvedValue(tripFixture({ ownerId: 'someone-else' }));
    await expect(useCase.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('MarkTripWalletUseCase', () => {
  const useCase = new MarkTripWalletUseCase(trips as never, currency as never);
  const input = {
    ...base,
    account: { archived: false, currency: 'USD', id: 'wallet-1' },
    userId: 'user-1',
  };

  it('SHOULD mark an active account in the trip currency', async () => {
    currency.countWallets.mockResolvedValue(0);
    currency.markWallet.mockResolvedValue({ created: true, wallet: walletFixture() });

    await expect(useCase.execute(input)).resolves.toMatchObject({ created: true });
    expect(currency.markWallet).toHaveBeenCalledWith('trip-1', 'wallet-1', 'user-1');
  });

  it('SHOULD refuse another currency, an archived account and an archived family', async () => {
    await expect(
      codeOf(useCase.execute({ ...input, account: { ...input.account, currency: 'EUR' } })),
    ).resolves.toMatchObject({ code: 'WALLET_CURRENCY_MISMATCH' });
    await expect(
      codeOf(useCase.execute({ ...input, account: { ...input.account, archived: true } })),
    ).resolves.toMatchObject({ code: 'WALLET_ACCOUNT_ARCHIVED' });
    trips.findById.mockResolvedValue(
      tripFixture({ currency: 'USD', status: TripStatus.CANCELLED }),
    );
    await expect(codeOf(useCase.execute(input))).resolves.toMatchObject({
      code: 'TRIP_CANCELLED_READ_ONLY',
    });
    expect(currency.markWallet).not.toHaveBeenCalled();
  });

  it('SHOULD refuse an 11th wallet but keep marking an account that is already one', async () => {
    currency.countWallets.mockResolvedValue(10);
    currency.findWallets.mockResolvedValue([]);
    await expect(codeOf(useCase.execute(input))).resolves.toMatchObject({ code: 'WALLET_LIMIT' });

    currency.findWallets.mockResolvedValue([walletFixture()]);
    currency.markWallet.mockResolvedValue({ created: false, wallet: walletFixture() });
    await expect(useCase.execute(input)).resolves.toMatchObject({ created: false });
  });
});

describe('UnmarkTripWalletUseCase and SetTripWalletOpeningRateUseCase', () => {
  const unmark = new UnmarkTripWalletUseCase(trips as never, currency as never);
  const opening = new SetTripWalletOpeningRateUseCase(trips as never, currency as never);

  it('SHOULD unmark a wallet AND answer WALLET_NOT_FOUND for an account that is not one', async () => {
    currency.unmarkWallet.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await expect(unmark.execute({ ...base, accountId: 'wallet-1' })).resolves.toMatchObject({
      trip: { id: 'trip-1' },
    });
    await expect(codeOf(unmark.execute({ ...base, accountId: 'x' }))).resolves.toMatchObject({
      code: 'WALLET_NOT_FOUND',
    });
  });

  it('SHOULD set or clear the opening rate AND answer WALLET_NOT_FOUND without a mark', async () => {
    currency.setOpeningRate
      .mockResolvedValueOnce(walletFixture({ openingRate: '5.400000' }))
      .mockResolvedValueOnce(null);

    await expect(
      opening.execute({ ...base, accountId: 'wallet-1', openingRate: '5.40' }),
    ).resolves.toMatchObject({ wallet: { openingRate: '5.400000' } });
    await expect(
      codeOf(opening.execute({ ...base, accountId: 'x', openingRate: null })),
    ).resolves.toMatchObject({ code: 'WALLET_NOT_FOUND' });
  });

  it('SHOULD reject a zero or malformed opening rate', async () => {
    await expect(
      opening.execute({ ...base, accountId: 'wallet-1', openingRate: '0' }),
    ).rejects.toBeDefined();
    await expect(
      opening.execute({ ...base, accountId: 'wallet-1', openingRate: '5.1234567' }),
    ).rejects.toBeDefined();
  });
});

describe('SetTripCurrencyPlanUseCase and DeleteTripCurrencyPlanUseCase', () => {
  const set = new SetTripCurrencyPlanUseCase(trips as never, currency as never);
  const remove = new DeleteTripCurrencyPlanUseCase(trips as never, currency as never);

  it('SHOULD save the plan in the trip currency with the alert rate', async () => {
    currency.savePlan.mockResolvedValue({ created: true, plan: planFixture() });

    await expect(
      set.execute({ ...base, alertRate: '5.50', target: 150000, userId: 'user-1' }),
    ).resolves.toMatchObject({ created: true });
    expect(currency.savePlan).toHaveBeenCalledWith(
      'trip-1',
      { alertRate: '5.50', currency: 'USD', target: 150000 },
      'user-1',
    );
  });

  it('SHOULD reject a zero target AND refuse a trip without currency', async () => {
    await expect(
      set.execute({ ...base, alertRate: null, target: 0, userId: 'user-1' }),
    ).rejects.toBeDefined();

    trips.findById.mockResolvedValue(tripFixture({ currency: null }));
    await expect(
      codeOf(set.execute({ ...base, alertRate: null, target: 1000, userId: 'user-1' })),
    ).resolves.toMatchObject({ code: 'TRIP_HAS_NO_CURRENCY' });
  });

  it('SHOULD delete the plan and report whether one existed', async () => {
    currency.deletePlan.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await expect(remove.execute(base)).resolves.toMatchObject({ deleted: true });
    await expect(remove.execute(base)).resolves.toMatchObject({ deleted: false });
  });
});

describe('internal reads', () => {
  it('SHOULD map plans by trip, list marks, list alerts and remember the sent day', async () => {
    currency.findPlansByTrips.mockResolvedValue([planFixture()]);
    currency.findWallets.mockResolvedValue([walletFixture()]);
    currency.findActiveAlerts.mockResolvedValue([{ tripId: 'trip-1' }]);

    const plans = await new FindTripCurrencyPlansUseCase(currency as never).execute({
      tripIds: ['trip-1'],
    });

    expect(plans.get('trip-1')?.targetAmount).toBe(150000);
    await expect(
      new FindTripWalletMarksUseCase(currency as never).execute({ tripId: 'trip-1' }),
    ).resolves.toHaveLength(1);
    await expect(
      new FindActiveFxAlertsUseCase(currency as never).execute({ today: '2026-12-16' }),
    ).resolves.toHaveLength(1);
    await new MarkFxAlertSentUseCase(currency as never).execute({
      day: '2026-12-16',
      tripId: 'trip-1',
    });
    expect(currency.markAlertSent).toHaveBeenCalledWith('trip-1', '2026-12-16');
  });
});

describe('AssertTripWalletWritableUseCase', () => {
  const useCase = new AssertTripWalletWritableUseCase(trips as never, currency as never);

  it('SHOULD answer the trip and its currency for a marked account', async () => {
    currency.findWallets.mockResolvedValue([walletFixture()]);

    await expect(useCase.execute({ ...base, accountId: 'wallet-1' })).resolves.toMatchObject({
      currency: 'USD',
    });
  });

  it('SHOULD answer WALLET_NOT_FOUND for an unmarked account AND refuse a cancelled trip', async () => {
    currency.findWallets.mockResolvedValue([]);
    await expect(codeOf(useCase.execute({ ...base, accountId: 'x' }))).resolves.toMatchObject({
      code: 'WALLET_NOT_FOUND',
    });

    trips.findById.mockResolvedValue(
      tripFixture({ currency: 'USD', status: TripStatus.CANCELLED }),
    );
    await expect(codeOf(useCase.execute({ ...base, accountId: 'x' }))).resolves.toMatchObject({
      code: 'TRIP_CANCELLED_READ_ONLY',
    });
  });
});
