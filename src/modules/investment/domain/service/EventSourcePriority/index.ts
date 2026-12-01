import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';

export type EventSource = 'b3' | 'brapi' | 'finnhub' | 'yahoo';

const PRIORITY: Record<QuoteMarket, EventSource[]> = {
  [QuoteMarket.B3]: ['b3', 'brapi', 'yahoo'],
  [QuoteMarket.US]: ['finnhub', 'yahoo'],
};

// Spec 132 FR 15: higher is better; an unknown source ranks below every known one.
export function priorityOf(market: QuoteMarket, source: string): number {
  const order = PRIORITY[market];
  const index = order.indexOf(source as EventSource);

  return index === -1 ? 0 : order.length - index;
}

// A source overwrites an existing event only when it ranks equal or higher.
export function mayOverwrite(market: QuoteMarket, existing: string, incoming: string): boolean {
  return priorityOf(market, incoming) >= priorityOf(market, existing);
}

// Spec 132 FR 14: the key no longer carries the source.
export function eventKey(parts: {
  date: string;
  market: QuoteMarket;
  ticker: string;
  type: string;
}): string {
  return `${parts.market}:${parts.ticker}:${parts.type}:${parts.date}`;
}
