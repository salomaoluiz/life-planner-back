import { InvestmentIncomeType } from '@investment/domain/enum';
import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';
import {
  IncomeSeriesRule,
  occurrencesBetween,
} from '@investment/domain/service/IncomeSeriesSchedule';
import { addDays } from '@investment/domain/service/MarketDate';
import { Decimal8 } from '@shared/infra/decimal';

const LOOKBACK_MONTHS = 12;
const PAYMENT_WINDOW_DAYS = 3;

export interface MatcherAsset {
  firstBuyDate: null | string;
  id: string;
  market: QuoteMarket;
  // Position at the end of `date` (operations dated on or before it), spec 102 `PositionCalculator`.
  positionAt: (date: string) => Decimal8;
  ticker: string;
}
export interface MatcherEvent {
  exDate: string;
  id: string;
  market: QuoteMarket;
  paymentDate: null | string;
  ticker: string;
  type: InvestmentIncomeType;
}
export interface MatcherIncome {
  assetId: string;
  exDate: null | string;
  paymentDate: string;
  // Spec 115 FR 28: an occurrence of a series matches by payment date, not by ex-date.
  seriesId?: null | string;
  type: InvestmentIncomeType;
}
// Spec 115 FR 28: an active series blocks the events it already covers (real or projected occurrences).
export interface MatcherInput {
  assets: MatcherAsset[];
  events: MatcherEvent[];
  incomes: MatcherIncome[];
  // `${assetId}:${eventId}` of every suggestion in any state.
  existing: Set<string>;
  series?: MatcherSeries[];
  today: string;
}
export interface MatcherSeries {
  assetId: string;
  rule: IncomeSeriesRule;
  type: InvestmentIncomeType;
}
export interface NewSuggestion {
  assetId: string;
  eventId: string;
  quantity: Decimal8;
}

export function suggestionKey(assetId: string, eventId: string): string {
  return `${assetId}:${eventId}`;
}

// Spec 107 FR 26: events that become a suggestion of an asset.
export function matchSuggestions(input: MatcherInput): NewSuggestion[] {
  const cutoff = monthsAgo(input.today, LOOKBACK_MONTHS);
  const result: NewSuggestion[] = [];

  for (const asset of input.assets) {
    if (!asset.firstBuyDate) {
      continue;
    }

    for (const event of input.events) {
      if (event.market !== asset.market || event.ticker !== asset.ticker) {
        continue;
      }
      // fix-8: only an income with a confirmed payment date from today on is worth a suggestion.
      if (event.paymentDate === null || event.paymentDate < input.today) {
        continue;
      }
      if (event.exDate < asset.firstBuyDate || event.exDate < cutoff) {
        continue;
      }
      if (input.existing.has(suggestionKey(asset.id, event.id))) {
        continue;
      }
      if (alreadyEntered(input.incomes, asset.id, event)) {
        continue;
      }
      if (coveredBySeries(input.series ?? [], asset.id, event)) {
        continue;
      }

      const quantity = asset.positionAt(event.exDate);

      if (quantity.isPositive()) {
        result.push({ assetId: asset.id, eventId: event.id, quantity });
      }
    }
  }

  return result;
}
export function monthsAgo(date: string, months: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);

  value.setUTCMonth(value.getUTCMonth() - months);

  return value.toISOString().slice(0, 10);
}

function alreadyEntered(incomes: MatcherIncome[], assetId: string, event: MatcherEvent): boolean {
  return incomes.some((income) => {
    if (income.assetId !== assetId || income.type !== event.type) {
      return false;
    }
    if (income.exDate && !income.seriesId) {
      return income.exDate === event.exDate;
    }

    return (
      event.paymentDate !== null &&
      income.paymentDate >= addDays(event.paymentDate, -PAYMENT_WINDOW_DAYS) &&
      income.paymentDate <= addDays(event.paymentDate, PAYMENT_WINDOW_DAYS)
    );
  });
}
function coveredBySeries(series: MatcherSeries[], assetId: string, event: MatcherEvent): boolean {
  if (event.paymentDate === null) {
    return false;
  }

  const from = addDays(event.paymentDate, -PAYMENT_WINDOW_DAYS);
  const to = addDays(event.paymentDate, PAYMENT_WINDOW_DAYS);

  return series.some(
    (item) =>
      item.assetId === assetId &&
      item.type === event.type &&
      occurrencesBetween(item.rule, from, to, 1).length > 0,
  );
}
