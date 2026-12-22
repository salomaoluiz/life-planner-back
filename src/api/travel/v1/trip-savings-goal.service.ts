import { Injectable } from '@nestjs/common';

import {
  CandidatesApiType,
  GoalApiType,
  GoalResponseApiType,
  SourceApiType,
} from '@api/travel/v1/dto/savings-goal.dto';
import { TripWalletValuationService } from '@api/travel/v1/trip-wallet-valuation.service';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetAccountsByIdsUseCase } from '@finance/application/use-case/GetAccountsByIdsUseCase';
import {
  AccountSavingsValue,
  GetAccountsSavingsValuesUseCase,
} from '@finance/application/use-case/GetAccountsSavingsValuesUseCase';
import { GetAccountsUseCase } from '@finance/application/use-case/GetAccountsUseCase';
import {
  GetTransferSeriesUseCase,
  TransferSeriesSummary,
} from '@finance/application/use-case/GetTransferSeriesUseCase';
import { GetTripPaidExpenseUseCase } from '@finance/application/use-case/GetTripPaidExpenseUseCase';
import { AccountStatus, AccountType } from '@finance/domain/enum';
import { computeValue } from '@finance/domain/service/LocalAmount';
import { GetAssetsUseCase } from '@investment/application/use-case/GetAssetsUseCase';
import {
  AssetSavingsValue,
  GetAssetValuesAtUseCase,
} from '@investment/application/use-case/GetAssetValuesAtUseCase';
import { GetFxRatesOnOrBeforeUseCase } from '@investment/application/use-case/GetFxRatesOnOrBeforeUseCase';
import { InvestmentAssetStatus } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { requirePlanned } from '@travel/application/service/TripAccess';
import { ClearTripSavingsTransferUseCase } from '@travel/application/use-case/ClearTripSavingsTransferUseCase';
import { DeleteTripSavingsGoalUseCase } from '@travel/application/use-case/DeleteTripSavingsGoalUseCase';
import { OwnerTripGoal } from '@travel/application/use-case/FindOwnerTripSavingsGoalsUseCase';
import { FindTripSavingsGoalsUseCase } from '@travel/application/use-case/FindTripSavingsGoalsUseCase';
import { GetTripBudgetUseCase } from '@travel/application/use-case/GetTripBudgetUseCase';
import { GetTripSavingsGoalUseCase } from '@travel/application/use-case/GetTripSavingsGoalUseCase';
import { SetTripSavingsGoalUseCase } from '@travel/application/use-case/SetTripSavingsGoalUseCase';
import { SetTripSavingsTransferUseCase } from '@travel/application/use-case/SetTripSavingsTransferUseCase';
import { OwnerAccess } from '@travel/domain/entity/OwnerAccess';
import { TripEntity } from '@travel/domain/entity/TripEntity';
import { TripSavingsGoalEntity } from '@travel/domain/entity/TripSavingsGoalEntity';
import { TripSavingsGoalState, TripSavingsSourceKind } from '@travel/domain/enum';
import {
  computeTripSavingsPlan,
  SavingsSnapshot,
  SavingsSourceValue,
} from '@travel/domain/service/TripSavingsPlan';

export interface TripGoalCardView {
  color: string;
  deadline: string;
  icon: string;
  percentBp: number;
  perMonth: number;
  saved: number;
  state: 'BEHIND' | 'DONE' | 'ON_TRACK' | 'PLAN_ONLY';
  target: number;
  tripId: string;
  tripName: string;
}

interface Figures {
  accounts: Map<string, AccountSavingsValue>;
  assets: Map<string, AssetSavingsValue>;
  paid: Record<string, number>;
  rates: Map<string, string>;
}

function dayBefore(day: string): string {
  const moved = new Date(`${day}T00:00:00Z`);

  moved.setUTCDate(moved.getUTCDate() - 1);

  return moved.toISOString().slice(0, 10);
}
function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}
function previousMonthStart(day: string): string {
  return monthStart(dayBefore(monthStart(day)));
}
function rateKey(currency: string, date: string): string {
  return `${currency}|${date}`;
}
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

// Spec 161: the API resolves the caller, reads the figures in finance and investment (one grouped read each) and hands
// the pure `computeTripSavingsPlan` what it needs. Every rule lives in the use cases and the domain services.
@Injectable()
export class TripSavingsGoalService {
  constructor(
    private readonly getTripSavingsGoalUseCase: GetTripSavingsGoalUseCase,
    private readonly setTripSavingsGoalUseCase: SetTripSavingsGoalUseCase,
    private readonly deleteTripSavingsGoalUseCase: DeleteTripSavingsGoalUseCase,
    private readonly setTripSavingsTransferUseCase: SetTripSavingsTransferUseCase,
    private readonly clearTripSavingsTransferUseCase: ClearTripSavingsTransferUseCase,
    private readonly findTripSavingsGoalsUseCase: FindTripSavingsGoalsUseCase,
    private readonly getTripBudgetUseCase: GetTripBudgetUseCase,
    private readonly getAccountsSavingsValuesUseCase: GetAccountsSavingsValuesUseCase,
    private readonly getAccountsByIdsUseCase: GetAccountsByIdsUseCase,
    private readonly getAccountsUseCase: GetAccountsUseCase,
    private readonly getTransferSeriesUseCase: GetTransferSeriesUseCase,
    private readonly getTripPaidExpenseUseCase: GetTripPaidExpenseUseCase,
    private readonly getAssetValuesAtUseCase: GetAssetValuesAtUseCase,
    private readonly getAssetsUseCase: GetAssetsUseCase,
    private readonly getFxRatesOnOrBeforeUseCase: GetFxRatesOnOrBeforeUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly tripWalletValuationService: TripWalletValuationService,
  ) {}

  async candidates(userId: string, id: string, today = utcToday()): Promise<CandidatesApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.getTripSavingsGoalUseCase.execute({ accessibleOwners, id });
    const [accounts, assets] = await Promise.all([
      this.getAccountsUseCase.execute({ accessibleOwners, ownerIds: [trip.ownerId], today }),
      this.getAssetsUseCase.execute({
        accessibleOwners,
        ownerId: trip.ownerId,
        status: InvestmentAssetStatus.ACTIVE,
      }),
    ]);
    const owned = accounts
      .filter(
        ({ account }) =>
          account.status === AccountStatus.ACTIVE &&
          account.owner === trip.owner &&
          account.ownerId === trip.ownerId,
      )
      .sort(
        (a, b) =>
          Number(b.account.type === AccountType.SAVINGS) -
            Number(a.account.type === AccountType.SAVINGS) ||
          a.account.name.toLowerCase().localeCompare(b.account.name.toLowerCase()),
      );
    const values = await this.getAssetValuesAtUseCase.execute({
      assetIds: assets.map((item) => item.asset.id),
      contributions: null,
      dates: [today],
      today,
    });
    const valueOf = new Map(values.map((value) => [value.id, value.values[today] ?? 0]));

    return {
      accounts: owned.map(({ account, balance }) => ({
        balance,
        currency: account.currency,
        id: account.id,
        name: account.name,
        type: account.type,
      })),
      assets: assets
        .filter(({ asset }) => asset.owner === trip.owner && asset.ownerId === trip.ownerId)
        .sort((a, b) => a.asset.name.toLowerCase().localeCompare(b.asset.name.toLowerCase()))
        .map(({ asset }) => ({
          assetClass: asset.assetClass,
          id: asset.id,
          name: asset.name,
          value: valueOf.get(asset.id) ?? 0,
        })),
    };
  }

  async clearTransfer(userId: string, id: string): Promise<void> {
    await this.clearTripSavingsTransferUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async get(userId: string, id: string, today = utcToday()): Promise<GoalResponseApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { goal, readOnly, trip } = await this.getTripSavingsGoalUseCase.execute({
      accessibleOwners,
      id,
    });

    return this.build({ accessibleOwners, goal, readOnly, today, trip });
  }

  // FR 22: the Home line of every BEFORE trip in ONE goal read (the figures of each goal are read per goal, at most
  // two goals on the Home).
  private async build(params: {
    accessibleOwners: OwnerAccess[];
    goal: null | TripSavingsGoalEntity;
    readOnly: boolean;
    today: string;
    trip: TripEntity;
  }): Promise<GoalResponseApiType> {
    const { accessibleOwners, goal, readOnly, today } = params;
    const trip = requirePlanned(params.trip);

    if (!goal) {
      return { goal: null, readOnly };
    }

    const target = await this.targetOf(accessibleOwners, goal, trip);
    const finished = today >= trip.startDate;
    const thisMonth = monthStart(today);
    const firstMonth = goal.createdAt.toISOString().slice(0, 7) >= today.slice(0, 7);
    const dates = {
      deadline: finished ? goal.deadline : null,
      monthBefore: firstMonth || finished ? null : dayBefore(previousMonthStart(today)),
      previous: firstMonth || finished ? null : dayBefore(thisMonth),
    };
    const asked = [today, ...Object.values(dates).filter((date): date is string => date !== null)];
    const figures = await this.figures({
      accessibleOwners,
      asked: [...new Set(asked)],
      goal,
      inflowFrom: thisMonth,
      today,
      trip,
    });
    const series = goal.transferRecurrenceId
      ? await this.getTransferSeriesUseCase.execute({
          accessibleOwners,
          id: goal.transferRecurrenceId,
        })
      : undefined;
    const transferAmount = await this.transferAmountOf(series, goal, figures, today);
    const snapshot = (date: string): SavingsSnapshot => this.snapshotAt(goal, figures, date, today);
    const plan = computeTripSavingsPlan({
      atDeadline: dates.deadline ? snapshot(dates.deadline) : null,
      createdOn: goal.createdAt.toISOString().slice(0, 10),
      deadline: goal.deadline,
      inflowsThisMonth: this.inflows(goal, figures, today),
      monthBefore: dates.monthBefore ? snapshot(dates.monthBefore) : null,
      now: snapshot(today),
      previousMonth: dates.previous ? snapshot(dates.previous) : null,
      target,
      today,
      transferAmount: series && !series.ended ? transferAmount : null,
      tripStartDate: trip.startDate,
    });
    const view: GoalApiType = {
      alreadyPaid: plan.alreadyPaid,
      deadline: goal.deadline,
      followBudget: goal.followBudget,
      id: goal.id,
      left: plan.left,
      monthsLeft: plan.state === TripSavingsGoalState.FINISHED ? null : plan.monthsLeft,
      percentBp: plan.percentBp,
      perMonth: plan.state === TripSavingsGoalState.FINISHED ? null : plan.perMonth,
      previousMonth: plan.previousMonth,
      readOnly,
      result: plan.result ? { ...plan.result, at: goal.deadline } : null,
      saved: plan.saved,
      sources: goal.sources.map((source, index) =>
        this.sourceView(source, figures, today, plan.counted[index] ?? 0),
      ),
      state: plan.state,
      target,
      targetSource: goal.followBudget ? 'BUDGET' : 'FIXED',
      thisMonth: plan.state === TripSavingsGoalState.FINISHED ? null : plan.thisMonth,
      transfer:
        series && !series.ended && series.toAccountId
          ? {
              amount: transferAmount ?? series.amount,
              belowNeed:
                plan.state === TripSavingsGoalState.FINISHED ? null : plan.transferBelowNeed,
              dayOfMonth: series.dayOfMonth,
              endDate: series.endDate,
              fromAccountName: series.fromAccountName,
              nextTransferId: series.nextTransferId,
              recurrenceId: series.id,
              toAccountName: series.toAccountName ?? '',
            }
          : null,
    };

    return { goal: view, readOnly };
  }

  private async figures(params: {
    accessibleOwners: OwnerAccess[];
    asked: string[];
    goal: TripSavingsGoalEntity;
    inflowFrom: string;
    today: string;
    trip: TripEntity;
  }): Promise<Figures> {
    const { accessibleOwners, asked, goal, inflowFrom, today, trip } = params;
    const accountIds = goal.sources.flatMap((source) =>
      source.accountId ? [source.accountId] : [],
    );
    const assetIds = goal.sources.flatMap((source) => (source.assetId ? [source.assetId] : []));
    const [accounts, assets, paid] = await Promise.all([
      this.getAccountsSavingsValuesUseCase.execute({
        accountIds,
        dates: asked,
        inflows: { from: inflowFrom, to: today },
        today,
      }),
      this.getAssetValuesAtUseCase.execute({
        assetIds,
        contributions: { from: inflowFrom, to: today },
        dates: asked,
        today,
      }),
      this.getTripPaidExpenseUseCase.execute({
        cutoffs: asked,
        resolveRates: async (needs) => this.getFxRatesOnOrBeforeUseCase.execute({ needs }),
        tripId: trip.id,
        wallet: await this.tripWalletValuationService.valuationOf(accessibleOwners, trip, today),
      }),
    ]);
    // ONE batched rate read for every foreign account and day, plus the origin of the monthly transfer (today).
    const needs = new Map<string, { currency: string; date: string }>();

    for (const account of accounts) {
      if (account.currency !== 'BRL') {
        for (const date of asked) {
          needs.set(rateKey(account.currency, date), { currency: account.currency, date });
        }
      }
    }

    const rates = new Map<string, string>();

    if (needs.size > 0) {
      try {
        for (const rate of await this.getFxRatesOnOrBeforeUseCase.execute({
          needs: [...needs.values()],
        })) {
          rates.set(rateKey(rate.currency, rate.date), rate.rate);
        }
      } catch {
        // A failing rate read marks the sources "No rate"; it never fails the response.
      }
    }

    return {
      accounts: new Map(accounts.map((account) => [account.id, account])),
      assets: new Map(assets.map((asset) => [asset.id, asset])),
      paid: paid.paidByCutoff,
      rates,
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

  // Spec 168 FR 22: the goals of the trips of the owners as the cards of the finance goals list (read only, 161 state).
  async goalCards(
    accessibleOwners: OwnerAccess[],
    entries: OwnerTripGoal[],
    today: string,
  ): Promise<TripGoalCardView[]> {
    const cards = await Promise.all(
      entries.map(async ({ goal, trip }): Promise<null | TripGoalCardView> => {
        const view = await this.build({ accessibleOwners, goal, readOnly: true, today, trip });
        const state = view.goal?.state;

        if (!view.goal || state === undefined || state === TripSavingsGoalState.FINISHED) {
          return null;
        }

        return {
          color: trip.color,
          deadline: view.goal.deadline.slice(0, 7),
          icon: trip.icon,
          percentBp: view.goal.percentBp,
          perMonth: view.goal.perMonth ?? 0,
          saved: view.goal.saved,
          state: state as TripGoalCardView['state'],
          target: view.goal.target,
          tripId: trip.id,
          tripName: trip.name,
        };
      }),
    );

    return cards.flatMap((card) => (card ? [card] : []));
  }

  async homeLines(
    accessibleOwners: OwnerAccess[],
    trips: TripEntity[],
    today: string,
  ): Promise<Map<string, { percentBp: number; perMonth: number; state: 'BEHIND' | 'ON_TRACK' }>> {
    const goals = await this.findTripSavingsGoalsUseCase.execute({
      tripIds: trips.map((trip) => trip.id),
    });
    const lines = new Map<
      string,
      { percentBp: number; perMonth: number; state: 'BEHIND' | 'ON_TRACK' }
    >();

    await Promise.all(
      trips.map(async (trip) => {
        const goal = goals.get(trip.id);

        if (!goal) {
          return;
        }

        const view = await this.build({ accessibleOwners, goal, readOnly: true, today, trip });
        const state = view.goal?.state;

        if (
          view.goal &&
          view.goal.perMonth &&
          (state === TripSavingsGoalState.ON_TRACK || state === TripSavingsGoalState.BEHIND)
        ) {
          lines.set(trip.id, {
            percentBp: view.goal.percentBp,
            perMonth: view.goal.perMonth,
            state,
          });
        }
      }),
    );

    return lines;
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.deleteTripSavingsGoalUseCase.execute({
      accessibleOwners: await this.getAccessibleOwners(userId),
      id,
    });
  }

  async save(
    userId: string,
    id: string,
    body: {
      deadline: string;
      followBudget: boolean;
      sources: {
        accountId?: string;
        assetId?: string;
        capAmount: null | number;
        kind: TripSavingsSourceKind;
      }[];
      targetAmount: null | number;
    },
    today = utcToday(),
  ): Promise<GoalResponseApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const { trip } = await this.getTripSavingsGoalUseCase.execute({ accessibleOwners, id });
    const { budget } = await this.getTripBudgetUseCase.execute({ accessibleOwners, id });
    const accountIds = body.sources.flatMap((source) =>
      source.accountId ? [source.accountId] : [],
    );
    const assetIds = body.sources.flatMap((source) => (source.assetId ? [source.assetId] : []));
    const [accounts, assets] = await Promise.all([
      this.getAccountsByIdsUseCase.execute({ accessibleOwners, ids: accountIds }),
      this.getAssetValuesAtUseCase.execute({
        assetIds,
        contributions: null,
        dates: [],
        today,
      }),
    ]);
    const saved = await this.setTripSavingsGoalUseCase.execute({
      accessibleOwners,
      deadline: body.deadline,
      followBudget: body.followBudget,
      hasBudget: budget !== null,
      id,
      sourceInfo: [
        ...accounts.map((account) => ({
          archived: account.status !== AccountStatus.ACTIVE,
          id: account.id,
          kind: TripSavingsSourceKind.ACCOUNT,
          owner: account.owner,
          ownerId: account.ownerId,
        })),
        ...assets.map((asset) => ({
          archived: asset.archived,
          id: asset.id,
          kind: TripSavingsSourceKind.ASSET,
          owner: asset.owner,
          ownerId: asset.ownerId,
        })),
      ],
      sources: body.sources,
      targetAmount: body.targetAmount,
      userId,
    });
    const view = await this.build({
      accessibleOwners,
      goal: saved.goal,
      readOnly: false,
      today,
      trip,
    });

    return saved.transferUnlinked ? { ...view, transferUnlinked: true } : view;
  }

  async setTransfer(
    userId: string,
    id: string,
    recurrenceId: string,
    today = utcToday(),
  ): Promise<GoalResponseApiType> {
    const accessibleOwners = await this.getAccessibleOwners(userId);
    const series = await this.getTransferSeriesUseCase.execute({
      accessibleOwners,
      id: recurrenceId,
    });

    await this.setTripSavingsTransferUseCase.execute({
      accessibleOwners,
      id,
      recurrenceId,
      series: series
        ? { ended: series.ended, isTransfer: series.isTransfer, toAccountId: series.toAccountId }
        : undefined,
    });

    return this.get(userId, id, today);
  }

  // FR 12: paid incoming rows of the account sources plus the BUY gross of the asset sources, in BRL.
  private inflows(goal: TripSavingsGoalEntity, figures: Figures, today: string): number {
    return goal.sources.reduce((sum, source) => {
      if (source.accountId) {
        const account = figures.accounts.get(source.accountId);

        return account
          ? sum + (this.toBrl(account.inflow, account.currency, figures, today) ?? 0)
          : sum;
      }

      return sum + (figures.assets.get(source.assetId ?? '')?.contribution ?? 0);
    }, 0);
  }

  private snapshotAt(
    goal: TripSavingsGoalEntity,
    figures: Figures,
    date: string,
    today: string,
  ): SavingsSnapshot {
    return {
      alreadyPaid: figures.paid[date] ?? 0,
      sources: goal.sources.map((source) => this.sourceValue(source, figures, date, today)),
    };
  }

  private sourceValue(
    source: TripSavingsGoalEntity['sources'][number],
    figures: Figures,
    date: string,
    today: string,
  ): SavingsSourceValue {
    if (source.accountId) {
      const account = figures.accounts.get(source.accountId);
      const native = account?.balances[date] ?? 0;
      const brl = account ? this.toBrl(native, account.currency, figures, date) : 0;

      return { cap: source.capAmount, rateMissing: brl === null, value: brl ?? 0 };
    }

    void today;

    return {
      cap: source.capAmount,
      rateMissing: false,
      value: figures.assets.get(source.assetId ?? '')?.values[date] ?? 0,
    };
  }

  private sourceView(
    source: TripSavingsGoalEntity['sources'][number],
    figures: Figures,
    today: string,
    counted: number,
  ): SourceApiType {
    if (source.accountId) {
      const account = figures.accounts.get(source.accountId);
      const native = account?.balances[today] ?? 0;
      const brl = account ? this.toBrl(native, account.currency, figures, today) : 0;

      return {
        accountId: source.accountId,
        accountType: account?.type,
        archived: account?.archived ?? false,
        cap: source.capAmount,
        counted,
        currency: account?.currency ?? 'BRL',
        id: source.id,
        kind: TripSavingsSourceKind.ACCOUNT,
        name: account?.name ?? '',
        rateMissing: brl === null,
        value: brl ?? 0,
      };
    }

    const asset = figures.assets.get(source.assetId ?? '');

    return {
      archived: asset?.archived ?? false,
      assetClass: asset?.assetClass,
      assetId: source.assetId ?? undefined,
      cap: source.capAmount,
      counted,
      id: source.id,
      kind: TripSavingsSourceKind.ASSET,
      name: asset?.name ?? '',
      value: asset?.values[today] ?? 0,
      valueKind: asset?.valueKind === 'FIXED_INCOME_NET' ? 'NET_ESTIMATE' : asset?.valueKind,
    };
  }

  // FR 1, 2: the target of a goal that follows the budget is read from the budget total on every read.
  private async targetOf(
    accessibleOwners: OwnerAccess[],
    goal: TripSavingsGoalEntity,
    trip: TripEntity,
  ): Promise<number> {
    if (!goal.followBudget) {
      return goal.targetAmount ?? 0;
    }

    const { budget } = await this.getTripBudgetUseCase.execute({ accessibleOwners, id: trip.id });

    return budget
      ? budget.lines.reduce((sum, line) => sum + line.amount, 0) + (budget.otherAmount ?? 0)
      : (goal.targetAmount ?? 0);
  }

  // The monthly transfer amount in BRL (the origin may be in another currency, converted by the latest rate).
  private toBrl(native: number, currency: string, figures: Figures, date: string): null | number {
    if (currency === 'BRL') {
      return native;
    }

    const rate = figures.rates.get(rateKey(currency, date));

    return rate ? computeValue(native, rate, currency) : null;
  }

  private async transferAmountOf(
    series: TransferSeriesSummary | undefined,
    goal: TripSavingsGoalEntity,
    figures: Figures,
    today: string,
  ): Promise<null | number> {
    void goal;

    if (!series || series.currency === 'BRL') {
      return series?.amount ?? null;
    }

    const known = figures.rates.get(rateKey(series.currency, today));

    if (known) {
      return computeValue(series.amount, known, series.currency);
    }

    try {
      const [rate] = await this.getFxRatesOnOrBeforeUseCase.execute({
        needs: [{ currency: series.currency, date: today }],
      });

      return rate ? computeValue(series.amount, rate.rate, series.currency) : null;
    } catch {
      return null;
    }
  }
}
