import { toAllocationAssets } from '@investment/application/service/AllocationAssets';
import { toAssetView } from '@investment/application/service/AssetView';
import { QuoteContext } from '@investment/application/service/QuoteContext';
import { toReviewNumbers } from '@investment/application/service/ReviewNumbers';
import { AssetListRow } from '@investment/domain/entity/AssetEntity';
import { PriceHistoryRow } from '@investment/domain/entity/QuoteEntity';
import { InvestmentAssetClass } from '@investment/domain/enum';
import { AllocationSettings, ReceivedIncomeSum } from '@investment/domain/repository';
import {
  AllocationStatus,
  AllocationTarget,
  buildAllocationView,
} from '@investment/domain/service/AllocationView';
import { sectorKey } from '@investment/domain/service/SectorLabels';

// Spec 170 FR 17-20 and section 7: the numbers of the "Dados para responder" panel, from stored data only.
export const TOP_POSITIONS = 5;
export const OWNER_SECTORS_MAX = 30;

export interface ReviewContext {
  assetClass: {
    assetClass: InvestmentAssetClass;
    currentBp: number;
    gapCents: null | number;
    status: AllocationStatus;
    targetBp: null | number;
  };
  concentration: {
    classBp: number;
    classRoomCents: null | number;
    idealInClassBp: null | number;
    maxClassBp: null | number;
    maxPortfolioBp: null | number;
    portfolioBp: number;
    portfolioRoomCents: null | number;
  };
  price: {
    averagePriceCents: null | number;
    change12mBp: null | number;
    incomes12mCents: null | number;
    resultBp: null | number;
    unitPriceCents: null | number;
    yieldOnCostBp: null | number;
  };
  quotes: { asOf: Date | null; stale: boolean };
  sector: {
    assetCount: number;
    name: null | string;
    ownerSectors: string[];
    portfolioBp: number;
    source: null | string;
  };
  topPositions: {
    assetId: string;
    name: string;
    portfolioBp: number;
    sameSector: boolean;
    sector: null | string;
    ticker: null | string;
  }[];
}
export interface ReviewContextInput {
  // Closes read for the asset (the latest on or before `twelveMonthsAgo`); empty without history.
  history: PriceHistoryRow[];
  // Received incomes of the asset in the last 12 months; `null` when the class has no incomes read.
  incomes: null | ReceivedIncomeSum[];
  quotes: QuoteContext;
  // The ACTIVE assets of the asset's owner, loaded once (spec 083).
  rows: AssetListRow[];
  settings: AllocationSettings | undefined;
  targetId: string;
  targets: AllocationTarget[];
  // The calendar day `today - 365`, the reference of the 12 month change.
  twelveMonthsAgo: string;
}

const QUOTED_CLASSES: InvestmentAssetClass[] = [
  InvestmentAssetClass.BR_REIT,
  InvestmentAssetClass.BR_STOCK,
  InvestmentAssetClass.FOREIGN_STOCK,
];

export function buildReviewContext(input: ReviewContextInput): ReviewContext {
  const target = input.rows.find((row) => row.id === input.targetId);

  if (!target) {
    throw new Error('The asset is not among the rows of its owner');
  }

  const numbers = toReviewNumbers(input.rows, input.quotes);
  const mine = numbers.assets.get(target.id);
  const snapshot = mine?.snapshot;
  const { assets } = toAllocationAssets(input.rows, input.quotes);
  const allocation = buildAllocationView({ assets, targets: input.targets });
  const assetView = allocation.assets.find((item) => item.assetId === target.id);
  const classView = allocation.classes.find((item) => item.assetClass === target.assetClass);
  const valueCents = snapshot?.currentValueCents ?? 0;
  const totalCents = [...numbers.assets.values()].reduce(
    (sum, item) => sum + item.snapshot.currentValueCents,
    0,
  );
  const classValueCents = classView?.valueCents ?? 0;
  const maxPortfolioBp = input.settings?.maxAssetPortfolioBp ?? null;
  const maxClassBp = classView?.maxAssetInClassBp ?? null;
  const key = target.sector ? sectorKey(target.sector) : null;
  const sectorOf = new Map(input.rows.map((row) => [row.id, row.sector]));
  const open = [...numbers.assets.values()]
    .filter((item) => item.snapshot.currentValueCents > 0)
    .sort(
      (a, b) =>
        b.snapshot.currentValueCents - a.snapshot.currentValueCents ||
        (a.ticker ?? a.name).localeCompare(b.ticker ?? b.name),
    );
  const inSector = key
    ? open.filter((item) => {
        const sector = sectorOf.get(item.assetId);

        return sector ? sectorKey(sector) === key : false;
      })
    : [];
  const sectorValue = inSector.reduce((sum, item) => sum + item.snapshot.currentValueCents, 0);
  const sectorAssets = new Set(inSector.map((item) => item.assetId));

  if (key) {
    sectorAssets.add(target.id);
  }

  return {
    assetClass: {
      assetClass: target.assetClass,
      currentBp: classView?.currentBp ?? bp(classValueCents, totalCents),
      gapCents: classView?.gapCents ?? null,
      status: classView?.status ?? 'NO_TARGET',
      targetBp: classView?.targetBp ?? null,
    },
    concentration: {
      classBp: assetView?.currentInClassBp ?? 0,
      classRoomCents: limitRoom(maxClassBp, classValueCents, valueCents),
      idealInClassBp: assetView?.idealInClassBp ?? null,
      maxClassBp,
      maxPortfolioBp,
      portfolioBp: snapshot?.portfolioBp ?? 0,
      portfolioRoomCents: limitRoom(maxPortfolioBp, totalCents, valueCents),
    },
    price: priceOf(input, target, snapshot?.resultBp ?? null, snapshot?.costCents ?? 0),
    quotes: numbers.quotes,
    sector: {
      assetCount: sectorAssets.size,
      name: target.sector,
      ownerSectors: ownerSectors(input.rows),
      portfolioBp: bp(sectorValue, totalCents),
      source: target.sectorSource,
    },
    topPositions: open.slice(0, TOP_POSITIONS).map((item) => {
      const sector = sectorOf.get(item.assetId) ?? null;

      return {
        assetId: item.assetId,
        name: item.name,
        portfolioBp: item.snapshot.portfolioBp ?? 0,
        sameSector: key !== null && sector !== null && sectorKey(sector) === key,
        sector,
        ticker: item.ticker,
      };
    }),
  };
}

function bp(part: number, whole: number): number {
  return whole <= 0 ? 0 : Math.round((part / whole) * 10_000);
}
function limitRoom(limitBp: null | number, baseCents: number, valueCents: number): null | number {
  return limitBp === null ? null : Math.round((limitBp * baseCents) / 10_000) - valueCents;
}

// The distinct sectors the owner already uses (case and accent insensitive), first spelling kept, sorted by name.
function ownerSectors(rows: AssetListRow[]): string[] {
  const seen = new Map<string, string>();

  for (const row of rows) {
    if (row.sector && !seen.has(sectorKey(row.sector))) {
      seen.set(sectorKey(row.sector), row.sector);
    }
  }

  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'pt-BR')).slice(0, OWNER_SECTORS_MAX);
}

// FR 20: fixed income and private assets show only the result; a USD asset is shown in BRL at the stored rate.
function priceOf(
  input: ReviewContextInput,
  target: AssetListRow,
  resultBp: null | number,
  costCents: number,
): ReviewContext['price'] {
  const empty = {
    averagePriceCents: null,
    change12mBp: null,
    incomes12mCents: null,
    resultBp,
    unitPriceCents: null,
    yieldOnCostBp: null,
  };

  if (!QUOTED_CLASSES.includes(target.assetClass)) {
    return empty;
  }

  const view = toAssetView(target, input.quotes);
  const rate = target.currency === 'USD' ? Number(input.quotes.fx?.rate ?? Number.NaN) : 1;

  function toCents(value: null | number): null | number {
    return value === null || Number.isNaN(rate) ? null : Math.round(value * rate * 100);
  }

  const current = view.position.currentUnitPrice
    ? Number(view.position.currentUnitPrice.toFixed8())
    : null;
  const average = view.position.averagePrice ? Number(view.position.averagePrice) : null;
  const incomesCents = incomesOf(input.incomes, input.quotes);

  return {
    averagePriceCents: toCents(average),
    change12mBp: change12m(input.history, target, input.twelveMonthsAgo, current),
    incomes12mCents: incomesCents,
    resultBp,
    unitPriceCents: toCents(current),
    yieldOnCostBp: incomesCents !== null && costCents > 0 ? bp(incomesCents, costCents) : null,
  };
}

// Nearest close on or before the reference day against the current price, both in the asset currency.
function change12m(
  history: PriceHistoryRow[],
  target: AssetListRow,
  reference: string,
  current: null | number,
): null | number {
  const close = history
    .filter((row) => row.ticker === target.ticker && row.date <= reference)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const old = close ? Number(close.close.toFixed8()) : null;

  return current === null || old === null || old <= 0
    ? null
    : Math.round((current / old - 1) * 10_000);
}

// BRL cents; a USD sum needs the stored rate (without it the whole figure is unknown).
function incomesOf(incomes: null | ReceivedIncomeSum[], quotes: QuoteContext): null | number {
  if (incomes === null) {
    return null;
  }

  let total = 0;

  for (const income of incomes) {
    if (income.currency === 'BRL') {
      total += income.netAmount;
    } else if (income.currency === 'USD' && quotes.fx) {
      total += Math.round(income.netAmount * Number(quotes.fx.rate));
    } else {
      return null;
    }
  }

  return total;
}
