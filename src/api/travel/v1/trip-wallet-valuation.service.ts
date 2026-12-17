import { Injectable } from '@nestjs/common';

import { GetAccountsByIdsUseCase } from '@finance/application/use-case/GetAccountsByIdsUseCase';
import { GetAccountsSavingsValuesUseCase } from '@finance/application/use-case/GetAccountsSavingsValuesUseCase';
import {
  GetTripPurchasesUseCase,
  TripWalletTransfer,
} from '@finance/application/use-case/GetTripPurchasesUseCase';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import { TripWalletValuation } from '@finance/domain/entity/TripLink';
import { minorUnitFactor } from '@finance/domain/service/CurrencyMinorUnits';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { FindTripWalletMarksUseCase } from '@travel/application/use-case/FindTripWalletMarksUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripWalletEntity } from '@travel/domain/entity/TripCurrencyEntity';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import {
  averageCost,
  ExchangeBack,
  exchangeResult,
  tripAverage,
  WalletCostInput,
} from '@travel/domain/service/TripWalletMath';

export interface WalletFigures {
  accounts: Map<string, AccountEntity>;
  // Per readable wallet: the average cost (6 places) or null.
  averages: Record<string, null | string>;
  // Paid ledger balance now, in minor units of the trip currency.
  balances: Record<string, number>;
  currency: string;
  exchanges: ({ date: string; transferId: string } & ExchangeBack)[];
  factor: number;
  marks: Map<string, TripWalletEntity>;
  openings: Record<string, WalletOpening>;
  purchases: WalletPurchase[];
  tripAverage: null | string;
  valuation: TripWalletValuation;
}
export interface WalletOpening {
  amount: number;
  manual: boolean;
  rate: null | string;
}
export interface WalletPurchase {
  // Foreign minor units; null while the amount in is unknown ("waiting for the amount").
  date: string;
  fee: number;
  fromAccountId: null | string;
  received: null | number;
  // BRL cents paid, fee included (the fee is folded into the amount out, see the ledger of spec 162).
  paid: number;
  toAccountId: string;
  transferId: string;
  waitingAmount: boolean;
}

function dayBefore(day: string): string {
  const moved = new Date(`${day}T00:00:00Z`);

  moved.setUTCDate(moved.getUTCDate() - 1);

  return moved.toISOString().slice(0, 10);
}
function emptyFigures(currency: string): WalletFigures {
  return {
    accounts: new Map(),
    averages: {},
    balances: {},
    currency,
    exchanges: [],
    factor: minorUnitFactor(currency),
    marks: new Map(),
    openings: {},
    purchases: [],
    tripAverage: null,
    valuation: { purchaseTransferIds: [], walletRates: {} },
  };
}
function isForeign(currency: null | string): currency is string {
  return !!currency && currency !== 'BRL';
}

// Spec 162 FR 23: the exchange result of the trip, or null while nothing was exchanged back.
export function exchangeResultOf(
  figures: null | WalletFigures,
): { brl: number; exchanges: number } | null {
  if (!figures) {
    return null;
  }

  const result = exchangeResult(figures.exchanges, figures.averages, figures.factor);

  return result.exchanges > 0 ? result : null;
}
// The valuation only exists while the trip has a wallet with the data to value it.
export function valuationOfFigures(figures: null | WalletFigures): TripWalletValuation | undefined {
  return figures && figures.marks.size > 0 ? figures.valuation : undefined;
}

// Spec 162 FR 9-15: reads the wallets of a trip the caller can read (marks, accounts, the transfers linked to the trip,
// balances, opening rates: a fixed number of grouped reads) and runs the pure `TripWalletMath`. Every other trip read
// asks `valuationOf` for the wallet averages; a trip without currency costs no query, without marks one.
@Injectable()
export class TripWalletValuationService {
  constructor(
    private readonly findTripWalletMarksUseCase: FindTripWalletMarksUseCase,
    private readonly getAccountsByIdsUseCase: GetAccountsByIdsUseCase,
    private readonly getTripPurchasesUseCase: GetTripPurchasesUseCase,
    private readonly getAccountsSavingsValuesUseCase: GetAccountsSavingsValuesUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
  ) {}

  async figures(
    accessibleOwners: OwnerAccess[],
    trip: Pick<TripEntity, 'currency' | 'id' | 'startDate'>,
    today: string,
  ): Promise<null | WalletFigures> {
    if (!isForeign(trip.currency)) {
      return null;
    }

    const currency = trip.currency;
    const figures = emptyFigures(currency);
    const stored = await this.findTripWalletMarksUseCase.execute({ tripId: trip.id });

    if (stored.length === 0) {
      return figures;
    }

    const readable = await this.getAccountsByIdsUseCase.execute({
      accessibleOwners,
      ids: stored.map((mark) => mark.accountId),
    });

    for (const account of readable) {
      if (account.currency === currency) {
        figures.accounts.set(account.id, account);
      }
    }
    for (const mark of stored) {
      if (figures.accounts.has(mark.accountId)) {
        figures.marks.set(mark.accountId, mark);
      }
    }

    const ids = [...figures.accounts.keys()];

    if (ids.length === 0) {
      return figures;
    }

    const transfers = await this.getTripPurchasesUseCase.execute({
      accountIds: ids,
      tripId: trip.id,
    });

    this.classify(figures, transfers, currency);

    const openingDates = this.openingDates(figures, today);
    const values = await this.getAccountsSavingsValuesUseCase.execute({
      accountIds: ids,
      dates: [...new Set([today, ...Object.values(openingDates)])],
      inflows: null,
      today,
    });
    const needsRate = ids.some((id) => {
      const opening = values.find((value) => value.id === id)?.balances[openingDates[id]] ?? 0;

      return opening > 0 && !figures.marks.get(id)?.openingRate;
    });
    const rateDate =
      trip.startDate !== undefined && trip.startDate < today ? trip.startDate : today;
    const rates = needsRate
      ? await this.getFxRatesOnOrBeforeUseCase.execute({ needs: [{ currency, date: rateDate }] })
      : [];
    const storedRate = rates[0]?.rate ?? null;
    const inputs: Record<string, WalletCostInput> = {};

    for (const id of ids) {
      const value = values.find((item) => item.id === id);
      const balance = value?.balances[today] ?? 0;
      const amount = Math.max(0, value?.balances[openingDates[id]] ?? 0);
      const manual = figures.marks.get(id)?.openingRate ?? null;

      figures.balances[id] = balance;
      figures.openings[id] = { amount, manual: manual !== null, rate: manual ?? storedRate };
      inputs[id] = {
        opening:
          amount > 0 && figures.openings[id].rate
            ? { amount, rate: figures.openings[id].rate }
            : null,
        purchases: figures.purchases
          .filter((purchase) => purchase.toAccountId === id && purchase.received !== null)
          .map((purchase) => ({ brl: purchase.paid, foreign: purchase.received ?? 0 })),
      };
      figures.averages[id] = averageCost(inputs[id], figures.factor);
    }

    figures.tripAverage = tripAverage(Object.values(inputs), figures.factor);
    figures.valuation = {
      purchaseTransferIds: figures.purchases.map((purchase) => purchase.transferId),
      walletRates: Object.fromEntries(
        Object.entries(figures.averages).flatMap(([id, rate]) => (rate ? [[id, rate]] : [])),
      ),
    };

    return figures;
  }

  // The first purchase (or the marking day) fixes the opening balance day of each wallet.
  private openingDates(figures: WalletFigures, today: string): Record<string, string> {
    const dates: Record<string, string> = {};

    for (const [id, mark] of figures.marks) {
      const first = figures.purchases
        .filter((purchase) => purchase.toAccountId === id)
        .map((purchase) => purchase.date)
        .sort()[0];
      const day = first ? dayBefore(first) : mark.createdAt.toISOString().slice(0, 10);

      dates[id] = day > today ? today : day;
    }

    return dates;
  }

  // Purchases: a BRL account into a wallet; exchanges back: a wallet into BRL. Anything else is not a currency movement.
  private classify(
    figures: WalletFigures,
    transfers: TripWalletTransfer[],
    currency: string,
  ): void {
    for (const transfer of transfers) {
      if (
        transfer.toAccountId &&
        figures.accounts.has(transfer.toAccountId) &&
        transfer.currencyOut === 'BRL' &&
        transfer.currencyIn === currency
      ) {
        figures.purchases.push({
          date: transfer.date,
          fee: 0,
          fromAccountId: transfer.fromAccountId,
          paid: transfer.amountOut,
          received: transfer.amountIn,
          toAccountId: transfer.toAccountId,
          transferId: transfer.id,
          waitingAmount: transfer.amountIn === null,
        });
      } else if (
        transfer.fromAccountId &&
        figures.accounts.has(transfer.fromAccountId) &&
        transfer.currencyOut === currency &&
        transfer.currencyIn === 'BRL' &&
        transfer.amountIn !== null
      ) {
        figures.exchanges.push({
          brlReceived: transfer.amountIn,
          date: transfer.date,
          fee: transfer.fee,
          foreign: transfer.amountOut,
          transferId: transfer.id,
          walletAccountId: transfer.fromAccountId,
        });
      }
    }
  }

  // Spec 162 FR 15: what `FindTripRows`, the budget, the day panel, the report and the savings goal receive.
  async valuationOf(
    accessibleOwners: OwnerAccess[],
    trip: Pick<TripEntity, 'currency' | 'id' | 'startDate'>,
    today: string,
  ): Promise<TripWalletValuation | undefined> {
    return valuationOfFigures(await this.figures(accessibleOwners, trip, today));
  }

  // Spec 162 FR 20: the readable wallets of the trip (the expense form lists them first), marks and accounts only.
  async accountIdsOf(
    accessibleOwners: OwnerAccess[],
    trip: Pick<TripEntity, 'currency' | 'id'>,
  ): Promise<string[]> {
    if (!isForeign(trip.currency)) {
      return [];
    }

    const stored = await this.findTripWalletMarksUseCase.execute({ tripId: trip.id });

    if (stored.length === 0) {
      return [];
    }

    const readable = await this.getAccountsByIdsUseCase.execute({
      accessibleOwners,
      ids: stored.map((mark) => mark.accountId),
    });

    return readable
      .filter((account) => account.currency === trip.currency)
      .map((account) => account.id);
  }
}
