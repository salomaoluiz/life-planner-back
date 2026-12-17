import { Injectable } from '@nestjs/common';

import {
  CandidatesApiType,
  CountOutputApiType,
  CurrencyViewApiType,
} from '@api/travel/v1/dto/trip-currency.dto';
import {
  TripWalletValuationService,
  WalletFigures,
} from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamiliesUseCase } from '@family/application/use-case/GetUserFamiliesUseCase';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { CreateAccountUseCase } from '@finance/application/use-case/CreateAccountUseCase';
import { CreateTransactionUseCase } from '@finance/application/use-case/CreateTransactionUseCase';
import { CreateTransferUseCase } from '@finance/application/use-case/CreateTransferUseCase';
import { GetAccountsByIdsUseCase } from '@finance/application/use-case/GetAccountsByIdsUseCase';
import { GetAccountsUseCase } from '@finance/application/use-case/GetAccountsUseCase';
import { GetTripPurchasesUseCase } from '@finance/application/use-case/GetTripPurchasesUseCase';
import { AccountStatus, AccountType, TransactionType } from '@finance/domain/enum';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';
import { requirePlanned, tripRefusal } from '@travel/application/service/TripAccess';
import { AssertTripWalletWritableUseCase } from '@travel/application/use-case/AssertTripWalletWritableUseCase';
import { DeleteTripCurrencyPlanUseCase } from '@travel/application/use-case/DeleteTripCurrencyPlanUseCase';
import { FindTripCurrencyPlansUseCase } from '@travel/application/use-case/FindTripCurrencyPlansUseCase';
import {
  GetTripCurrencyUseCase,
  TripCurrencyResult,
} from '@travel/application/use-case/GetTripCurrencyUseCase';
import { MarkTripWalletUseCase } from '@travel/application/use-case/MarkTripWalletUseCase';
import { SetTripCurrencyPlanUseCase } from '@travel/application/use-case/SetTripCurrencyPlanUseCase';
import { SetTripWalletOpeningRateUseCase } from '@travel/application/use-case/SetTripWalletOpeningRateUseCase';
import { UnmarkTripWalletUseCase } from '@travel/application/use-case/UnmarkTripWalletUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { isPlannedTrip, PlannedTrip, TripEntity } from '@travel/domain/entity/TripEntity';
import {
  countDifference,
  diffBp,
  exchangeResult,
  heldValue,
  leftover,
  planProgress,
  purchaseRate,
} from '@travel/domain/service/TripWalletMath';

export interface ExchangeBackBody {
  amountOut: number;
  date: string;
  description?: string;
  fee?: null | number;
  received: number;
  toAccountId: string;
  walletAccountId: string;
}
export interface PurchaseBody {
  date: string;
  description?: string;
  fee?: null | number;
  fromAccountId: string;
  notes?: null | string;
  paid: number;
  received: number;
  walletAccountId: string;
}

function boughtOf(figures: null | WalletFigures): number {
  return (figures?.purchases ?? []).reduce((sum, purchase) => sum + (purchase.received ?? 0), 0);
}
function tripRefOf(trip: TripEntity) {
  return { currency: trip.currency, id: trip.id, owner: trip.owner, ownerId: trip.ownerId };
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}
// Spec 162: the API resolves the caller, reads the wallets through `TripWalletValuationService` (a fixed number of
// grouped reads) and runs the pure `TripWalletMath`; every write goes through the finance and travel use cases.
@Injectable()
export class TripCurrencyService {
  constructor(
    private readonly getTripCurrencyUseCase: GetTripCurrencyUseCase,
    private readonly markTripWalletUseCase: MarkTripWalletUseCase,
    private readonly unmarkTripWalletUseCase: UnmarkTripWalletUseCase,
    private readonly setTripWalletOpeningRateUseCase: SetTripWalletOpeningRateUseCase,
    private readonly setTripCurrencyPlanUseCase: SetTripCurrencyPlanUseCase,
    private readonly deleteTripCurrencyPlanUseCase: DeleteTripCurrencyPlanUseCase,
    private readonly assertTripWalletWritableUseCase: AssertTripWalletWritableUseCase,
    private readonly findTripCurrencyPlansUseCase: FindTripCurrencyPlansUseCase,
    private readonly valuation: TripWalletValuationService,
    private readonly getAccountsByIdsUseCase: GetAccountsByIdsUseCase,
    private readonly getAccountsUseCase: GetAccountsUseCase,
    private readonly createAccountUseCase: CreateAccountUseCase,
    private readonly createTransferUseCase: CreateTransferUseCase,
    private readonly createTransactionUseCase: CreateTransactionUseCase,
    private readonly getTripPurchasesUseCase: GetTripPurchasesUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly getUserFamiliesUseCase: GetUserFamiliesUseCase,
    private readonly db: Database,
  ) {}

  async candidates(userId: string, id: string, today = utcToday()): Promise<CandidatesApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.getTripCurrencyUseCase.execute({ accessibleOwners, id });
    const marked = new Set(
      (await this.valuation.figures(accessibleOwners, trip, today))?.marks.keys() ?? [],
    );
    const owners = [userId, ...(trip.owner === OwnerType.FAMILY ? [trip.ownerId] : [])];
    const accounts = (
      await this.getAccountsUseCase.execute({ accessibleOwners, ownerIds: owners, today })
    ).filter(
      ({ account }) =>
        account.status === AccountStatus.ACTIVE &&
        account.currency === trip.currency &&
        !marked.has(account.id),
    );
    const received = new Set(
      (
        await this.getTripPurchasesUseCase.execute({
          accountIds: accounts.map(({ account }) => account.id),
          tripId: trip.id,
        })
      ).flatMap((transfer) => transfer.toAccountId ?? []),
    );
    return {
      accounts: accounts
        .map(({ account, balance }) => ({
          balance,
          id: account.id,
          name: account.name,
          owner: account.owner,
          receivedTripPurchase: received.has(account.id),
          type: account.type,
        }))
        .sort(
          (a, b) =>
            Number(b.receivedTripPurchase) - Number(a.receivedTripPurchase) ||
            Number(b.type === AccountType.CASH) - Number(a.type === AccountType.CASH) ||
            a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
        ),
    };
  }

  async count(
    userId: string,
    id: string,
    accountId: string,
    body: { categoryId: string; counted: number; date?: null | string; description?: string },
    today = utcToday(),
  ): Promise<CountOutputApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.assertTripWalletWritableUseCase.execute({
      accessibleOwners,
      accountId,
      id,
    });
    const figures = await this.valuation.figures(accessibleOwners, trip, today);
    const account = figures?.accounts.get(accountId);
    if (!figures || !account) {
      throw tripRefusal('WALLET_NOT_FOUND', 'The account is not a wallet of this trip');
    }
    const { aboveBalance, difference } = countDifference(
      figures.balances[accountId] ?? 0,
      body.counted,
    );
    if (aboveBalance) {
      throw tripRefusal('COUNT_ABOVE_BALANCE', 'The counted amount is above the balance');
    }
    if (difference === 0) {
      return { difference: 0 };
    }
    const { transaction } = await this.createTransactionUseCase.execute({
      accessibleOwners,
      accountId,
      categoryId: body.categoryId,
      date: body.date ?? today,
      description: body.description ?? 'Gastos não anotados',
      owner: account.owner,
      ownerId: account.ownerId,
      paid: true,
      today,
      trip: tripRefOf(trip),
      type: TransactionType.EXPENSE,
      value: difference,
    });
    return {
      difference,
      transactionId: transaction.id,
      view: await this.view(userId, id, today),
    };
  }

  async createWallet(
    userId: string,
    id: string,
    body: { name: string; owner: 'FAMILY' | 'USER' },
    today = utcToday(),
  ): Promise<CurrencyViewApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.getTripCurrencyUseCase.execute({ accessibleOwners, id });
    if (body.owner === 'FAMILY' && trip.owner !== OwnerType.FAMILY) {
      throw tripRefusal('WALLET_OWNER_INVALID', 'Only a family trip can have a family wallet');
    }
    const owner = body.owner === 'FAMILY' ? OwnerType.FAMILY : OwnerType.USER;
    const ownerId = body.owner === 'FAMILY' ? trip.ownerId : userId;
    await this.db.runInTransaction(async () => {
      const created = await this.createAccountUseCase.execute({
        accessibleOwners,
        currency: trip.currency as never,
        icon: 'cash',
        initialBalance: 0,
        name: body.name,
        owner,
        ownerId,
        today,
        type: AccountType.CASH,
      });
      await this.markTripWalletUseCase.execute({
        accessibleOwners,
        account: { archived: false, currency: created.account.currency, id: created.account.id },
        id,
        userId,
      });
    });
    return this.view(userId, id, today);
  }

  async deletePlan(userId: string, id: string): Promise<void> {
    await this.deleteTripCurrencyPlanUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async exchangeBack(
    userId: string,
    id: string,
    body: ExchangeBackBody,
    today = utcToday(),
  ): Promise<CurrencyViewApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.assertTripWalletWritableUseCase.execute({
      accessibleOwners,
      accountId: body.walletAccountId,
      id,
    });
    const [target] = await this.getAccountsByIdsUseCase.execute({
      accessibleOwners,
      ids: [body.toAccountId],
    });
    if (!target || target.currency !== 'BRL') {
      throw tripRefusal('EXCHANGE_TO_NOT_BRL', 'The exchange goes back to an account in R$');
    }
    const transfer = await this.createTransferUseCase.execute({
      accessibleOwners,
      amountIn: body.received,
      amountOut: body.amountOut,
      dateOut: body.date,
      description: body.description ?? `Câmbio · ${trip.name}`,
      fee: body.fee ?? null,
      fromAccountId: body.walletAccountId,
      paid: body.date <= today,
      requesterId: userId,
      toAccountId: body.toAccountId,
      today,
      trip: tripRefOf(trip),
    });
    return { ...(await this.view(userId, id, today)), createdId: transfer.id };
  }
  // Spec 162 FR 27: the Home line of every BEFORE trip with a plan that still has something to buy.
  private async build(
    accessibleOwners: OwnerAccess[],
    userId: string,
    result: TripCurrencyResult,
    today: string,
  ): Promise<CurrencyViewApiType> {
    const { plan, readOnly } = result;
    const trip = requirePlanned(result.trip);
    const currency = trip.currency ?? '';
    const figures = (await this.valuation.figures(accessibleOwners, trip, today)) as WalletFigures;
    const todayRate = await this.todayRate(currency, today);
    const names = await this.namesOf(accessibleOwners, userId, figures);
    const wallets = [...figures.marks.keys()].map((accountId) => {
      const account = figures.accounts.get(accountId);
      const opening = figures.openings[accountId];
      return {
        accountId,
        archived: account ? account.status !== AccountStatus.ACTIVE : false,
        average: figures.averages[accountId] ?? null,
        balance: figures.balances[accountId] ?? 0,
        name: account?.name ?? '',
        openingBalance: opening?.amount ?? 0,
        openingRate: opening?.rate ?? null,
        openingRateManual: opening?.manual ?? false,
        owner: account?.owner ?? OwnerType.USER,
        ownerName:
          account?.owner === OwnerType.FAMILY
            ? (names.families.get(account.ownerId) ?? null)
            : null,
        purchaseCount: figures.purchases.filter((purchase) => purchase.toAccountId === accountId)
          .length,
        type: account?.type ?? AccountType.CASH,
      };
    });
    const held = heldValue(
      wallets.map((wallet) => ({ average: wallet.average, balance: wallet.balance })),
      figures.factor,
    );
    const progress = plan
      ? planProgress({
          bought: boughtOf(figures),
          factor: figures.factor,
          plan: plan.targetAmount,
          startDate: trip.startDate,
          today,
        })
      : null;
    const exchanges = exchangeResult(figures.exchanges, figures.averages, figures.factor);
    return {
      average: figures.tripAverage,
      currency,
      diffBp: diffBp(figures.tripAverage, todayRate),
      exchangeResult: exchanges.exchanges > 0 ? exchanges : null,
      held: held.amount,
      heldBrl: held.brl,
      leftover: leftover(
        wallets.map((wallet) => ({ average: wallet.average, balance: wallet.balance })),
        today,
        trip.endDate,
        figures.factor,
      ),
      plan:
        plan && progress
          ? {
              alertRate: plan.alertRate,
              bought: progress.bought,
              finished: progress.finished,
              left: progress.left,
              monthsLeft: progress.monthsLeft,
              perMonth: progress.perMonth,
              target: progress.target,
            }
          : null,
      purchases: [...figures.purchases]
        .sort((a, b) => b.date.localeCompare(a.date) || b.transferId.localeCompare(a.transferId))
        .map((purchase) => ({
          date: purchase.date,
          fee: purchase.fee,
          fromAccountName: purchase.fromAccountId
            ? (names.origins.get(purchase.fromAccountId) ?? null)
            : null,
          paid: purchase.paid,
          rate:
            purchase.received === null
              ? null
              : purchaseRate(purchase.paid, 0, purchase.received, figures.factor),
          received: purchase.received,
          toAccountId: purchase.toAccountId,
          transferId: purchase.transferId,
          waitingAmount: purchase.waitingAmount,
        })),
      readOnly,
      todayRate,
      todayRateDate: todayRate ? today : null,
      unmarkedTripTransfers: 0,
      wallets,
    };
  }

  private async getAccessibleOwners(userId: string): Promise<OwnerAccess[]> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);
    return [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
  }

  async homeLines(
    accessibleOwners: OwnerAccess[],
    trips: TripEntity[],
    today: string,
  ): Promise<Map<string, { currency: string; left: number; todayRate: null | string }>> {
    const result = new Map<string, { currency: string; left: number; todayRate: null | string }>();
    const withCurrency = trips.filter(
      (trip): trip is PlannedTrip =>
        isPlannedTrip(trip) && !!trip.currency && trip.currency !== 'BRL' && today < trip.startDate,
    );
    if (withCurrency.length === 0) {
      return result;
    }
    const plans = await this.findTripCurrencyPlansUseCase.execute({
      tripIds: withCurrency.map((trip) => trip.id),
    });
    for (const trip of withCurrency) {
      const plan = plans.get(trip.id);
      if (!plan || plan.currency !== trip.currency) {
        continue;
      }
      const figures = await this.valuation.figures(accessibleOwners, trip, today);
      const progress = planProgress({
        bought: boughtOf(figures),
        factor: figures?.factor ?? 100,
        plan: plan.targetAmount,
        startDate: trip.startDate,
        today,
      });
      result.set(trip.id, {
        currency: plan.currency,
        left: progress.left,
        todayRate: await this.todayRate(plan.currency, today),
      });
    }
    return result;
  }

  async markWallet(
    userId: string,
    id: string,
    accountId: string,
    openingRate: null | string | undefined,
    today = utcToday(),
  ): Promise<CurrencyViewApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const [account] = await this.getAccountsByIdsUseCase.execute({
      accessibleOwners,
      ids: [accountId],
    });
    if (!account) {
      throw tripRefusal('WALLET_NOT_FOUND', 'The account was not found');
    }
    await this.markTripWalletUseCase.execute({
      accessibleOwners,
      account: {
        archived: account.status !== AccountStatus.ACTIVE,
        currency: account.currency,
        id: account.id,
      },
      id,
      userId,
    });
    if (openingRate !== undefined) {
      await this.setTripWalletOpeningRateUseCase.execute({
        accessibleOwners,
        accountId,
        id,
        openingRate,
      });
    }
    return this.view(userId, id, today);
  }

  private async namesOf(
    accessibleOwners: OwnerAccess[],
    userId: string,
    figures: WalletFigures,
  ): Promise<{ families: Map<string, string>; origins: Map<string, string> }> {
    const originIds = [
      ...new Set(figures.purchases.flatMap((purchase) => purchase.fromAccountId ?? [])),
    ];
    const hasFamily = [...figures.accounts.values()].some(
      (account) => account.owner === OwnerType.FAMILY,
    );
    const [origins, families] = await Promise.all([
      originIds.length > 0
        ? this.getAccountsByIdsUseCase.execute({ accessibleOwners, ids: originIds })
        : Promise.resolve([]),
      hasFamily ? this.getUserFamiliesUseCase.execute({ userId }) : Promise.resolve([]),
    ]);
    return {
      families: new Map(families.map((family) => [family.id, family.name])),
      origins: new Map(origins.map((account) => [account.id, account.name])),
    };
  }

  async registerPurchase(
    userId: string,
    id: string,
    body: PurchaseBody,
    today = utcToday(),
  ): Promise<CurrencyViewApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.getTripCurrencyUseCase.execute({ accessibleOwners, id });
    const accounts = await this.getAccountsByIdsUseCase.execute({
      accessibleOwners,
      ids: [body.fromAccountId, body.walletAccountId],
    });
    const from = accounts.find((account) => account.id === body.fromAccountId);
    const wallet = accounts.find((account) => account.id === body.walletAccountId);
    if (!from || !wallet) {
      throw tripRefusal('WALLET_NOT_FOUND', 'The account was not found');
    }
    if (from.currency !== 'BRL') {
      throw tripRefusal('PURCHASE_FROM_NOT_BRL', 'Pay with an account in R$');
    }
    // FR 7: the destination is marked when it is not a wallet yet, in the SAME transaction as the transfer. The fee is
    // folded into the amount out: the 098 fee row would sit on the wallet in its own currency.
    const transfer = await this.db.runInTransaction(async () => {
      await this.markTripWalletUseCase.execute({
        accessibleOwners,
        account: {
          archived: wallet.status !== AccountStatus.ACTIVE,
          currency: wallet.currency,
          id: wallet.id,
        },
        id,
        userId,
      });
      return this.createTransferUseCase.execute({
        accessibleOwners,
        amountIn: body.received,
        amountOut: body.paid + (body.fee ?? 0),
        dateOut: body.date,
        description: body.description ?? `Câmbio · ${trip.name}`,
        fromAccountId: body.fromAccountId,
        notes: body.notes ?? undefined,
        paid: body.date <= today,
        requesterId: userId,
        toAccountId: body.walletAccountId,
        today,
        trip: tripRefOf(trip),
      });
    });
    return { ...(await this.view(userId, id, today)), createdId: transfer.id };
  }

  async savePlan(
    userId: string,
    id: string,
    body: { alertRate: null | string; target: number },
    today = utcToday(),
  ): Promise<CurrencyViewApiType> {
    await this.setTripCurrencyPlanUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      alertRate: body.alertRate,
      id,
      target: body.target,
      userId,
    });
    return this.view(userId, id, today);
  }

  async setOpeningRate(
    userId: string,
    id: string,
    accountId: string,
    openingRate: null | string,
    today = utcToday(),
  ): Promise<CurrencyViewApiType> {
    await this.setTripWalletOpeningRateUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      accountId,
      id,
      openingRate,
    });
    return this.view(userId, id, today);
  }

  private async todayRate(currency: string, today: string): Promise<null | string> {
    try {
      const [found] = await this.getFxRatesOnOrBeforeUseCase.execute({
        needs: [{ currency, date: today }],
      });
      return found?.rate ?? null;
    } catch {
      return null;
    }
  }

  async unmarkWallet(userId: string, id: string, accountId: string): Promise<void> {
    await this.unmarkTripWalletUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      accountId,
      id,
    });
  }

  async view(userId: string, id: string, today = utcToday()): Promise<CurrencyViewApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const result = await this.getTripCurrencyUseCase.execute({ accessibleOwners, id });
    return this.build(accessibleOwners, userId, result, today);
  }
}
