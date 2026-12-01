import { QuoteMarket } from '@investment/domain/enum/QuoteMarket';

import { eventKey, mayOverwrite, priorityOf } from './index';

describe('EventSourcePriority', () => {
  it('SHOULD rank B3 over BRAPI over YAHOO on the B3 market', () => {
    expect(priorityOf(QuoteMarket.B3, 'b3')).toBeGreaterThan(priorityOf(QuoteMarket.B3, 'brapi'));
    expect(priorityOf(QuoteMarket.B3, 'brapi')).toBeGreaterThan(
      priorityOf(QuoteMarket.B3, 'yahoo'),
    );
  });

  it('SHOULD rank FINNHUB over YAHOO on the US market AND unknown last', () => {
    expect(priorityOf(QuoteMarket.US, 'finnhub')).toBeGreaterThan(
      priorityOf(QuoteMarket.US, 'yahoo'),
    );
    expect(priorityOf(QuoteMarket.US, 'b3')).toBe(0);
  });

  it('SHOULD let a higher or equal source overwrite AND never a lower one', () => {
    expect(mayOverwrite(QuoteMarket.B3, 'yahoo', 'b3')).toBe(true);
    expect(mayOverwrite(QuoteMarket.B3, 'yahoo', 'yahoo')).toBe(true);
    expect(mayOverwrite(QuoteMarket.B3, 'b3', 'yahoo')).toBe(false);
  });

  it('SHOULD build keys without the source', () => {
    expect(
      eventKey({ date: '2026-11-03', market: QuoteMarket.B3, ticker: 'PETR4', type: 'JCP' }),
    ).toBe('B3:PETR4:JCP:2026-11-03');
  });
});
