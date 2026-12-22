import { Inject, Injectable } from '@nestjs/common';

import {
  AccountSavingsValue,
  GetAccountsSavingsValuesUseCase,
} from '@finance/application/use-case/GetAccountsSavingsValuesUseCase';
import {
  GOAL_EXTERNAL_SOURCE,
  GoalAssetFigure,
  IFinanceAccountRepository,
  IGoalExternalSource,
} from '@finance/domain/repository';
import {
  cameInOf,
  capFreeOf,
  countSource,
  GoalSourceKind,
  GoalSourceMode,
} from '@finance/domain/service/GoalSavings';

export interface FigureDays {
  // Days the balance and the asset value are asked for (today and the day before the month).
  dates: string[];
  // The period of the inflows, inclusive.
  from: string;
  to: string;
  today: string;
}
export interface GoalFigures {
  accounts: Map<string, AccountSavingsValue>;
  assets: Map<string, GoalAssetFigure>;
  transferIns: { accountId: string; amount: number; fromAccountId: null | string }[];
}
// What a source needs to be counted (a stored source or one of a form that is not saved yet).
export interface SourceFigure {
  accountType: null | string;
  archived: boolean;
  assetClass: null | string;
  // What came in during the period of the figures (FR 7).
  cameIn: number;
  // Counted value on `today` (FR 5: negative 0, cap).
  counted: number;
  name: string;
  rateMissing: boolean;
  // The raw value on `today`.
  value: number;
  // The raw value on the day before the month.
  valueStart: number;
}
export interface SourceSpec {
  accountId: null | string;
  assetId: null | string;
  baseline: null | number;
  cap: null | number;
  kind: GoalSourceKind;
  mode: GoalSourceMode;
}

export function dayBefore(day: string): string {
  const moved = new Date(`${day}T00:00:00Z`);

  moved.setUTCDate(moved.getUTCDate() - 1);

  return moved.toISOString().slice(0, 10);
}
// Spec 168 FR 4, 5, 7: one source on one pair of days. `goalAccountIds` are the account sources of the same goal: a
// transfer from one of them is not new money for a `SINCE_START` source.
export function viewSource(
  spec: SourceSpec,
  goalAccountIds: ReadonlySet<string>,
  figures: GoalFigures,
  days: { startDay: string; today: string },
): SourceFigure {
  const account = spec.accountId ? figures.accounts.get(spec.accountId) : undefined;
  const asset = spec.assetId ? figures.assets.get(spec.assetId) : undefined;
  const value = account ? (account.balances[days.today] ?? 0) : (asset?.values[days.today] ?? 0);
  const valueStart = account
    ? (account.balances[days.startDay] ?? 0)
    : (asset?.values[days.startDay] ?? 0);
  const rateMissing = asset?.rateMissing ?? false;
  const base = {
    baseline: spec.baseline,
    kind: spec.kind,
    mode: spec.mode,
    rateMissing,
  };
  const startCounted = countSource({ ...base, cap: null, value: valueStart });
  const transferIn = figures.transferIns
    .filter(
      (row) =>
        row.accountId === spec.accountId &&
        (row.fromAccountId === null || !goalAccountIds.has(row.fromAccountId)),
    )
    .reduce((sum, row) => sum + row.amount, 0);

  return {
    accountType: account?.type ?? null,
    archived: account?.archived ?? asset?.archived ?? false,
    assetClass: asset?.assetClass ?? null,
    cameIn: cameInOf({
      assetBuyGross: asset?.contribution ?? 0,
      capFreeAtStart: capFreeOf(spec.cap, startCounted),
      kind: spec.kind,
      mode: spec.mode,
      paidInflows: account?.inflow ?? 0,
      transferInFromOutside: transferIn,
    }),
    counted: countSource({ ...base, cap: spec.cap, value }),
    name: account?.name ?? asset?.name ?? '',
    rateMissing,
    value,
    valueStart,
  };
}

// Spec 168 §11: the figures of every source of the request in ONE read of the accounts, ONE grouped read of the paid
// rows, ONE of the inflows, ONE of the `SINCE_START` transfer-ins and ONE of the assets (any number of goals).
@Injectable()
export class GoalFiguresService {
  constructor(
    private readonly accountValues: GetAccountsSavingsValuesUseCase,
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
    @Inject(GOAL_EXTERNAL_SOURCE) private readonly external: IGoalExternalSource,
  ) {}

  async load(
    refs: { accountIds: string[]; assetIds: string[]; sinceStartAccountIds: string[] },
    days: FigureDays,
  ): Promise<GoalFigures> {
    const accountIds = [...new Set(refs.accountIds)];
    const assetIds = [...new Set(refs.assetIds)];
    const sinceStart = [...new Set(refs.sinceStartAccountIds)];
    const [accounts, transferIns, assets] = await Promise.all([
      accountIds.length === 0
        ? Promise.resolve([])
        : this.accountValues.execute({
            accountIds,
            dates: days.dates,
            inflows: { from: days.from, to: days.to },
            today: days.today,
          }),
      sinceStart.length === 0
        ? Promise.resolve([])
        : this.accountRepository.findPaidTransferInflows({
            accountIds: sinceStart,
            from: days.from,
            to: days.to,
          }),
      assetIds.length === 0
        ? Promise.resolve([])
        : this.external.assetFigures({
            assetIds,
            contributions: { from: days.from, to: days.to },
            dates: days.dates,
            today: days.today,
          }),
    ]);

    return {
      accounts: new Map(accounts.map((account) => [account.id, account])),
      assets: new Map(assets.map((asset) => [asset.id, asset])),
      transferIns,
    };
  }
}
