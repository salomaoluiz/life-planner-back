import { emptyContext, quoteKey } from '@investment/application/service/QuoteContext';
import {
  allocationContext,
  allocationRow,
} from '@investment/domain/entity/mocks/allocation.fixture';
import { quoteFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { InvestmentAssetClass, InvestmentSectorSource } from '@investment/domain/enum';
import { QuoteMarket, QuoteSource } from '@investment/domain/enum/QuoteMarket';
import { Decimal8 } from '@shared/infra/decimal';

import { buildReviewContext, ReviewContextInput } from './index';

const stock = InvestmentAssetClass.BR_STOCK;
// Every row below is 100 units valued at the stored quote: R$ 1.053,00 = 105_300 cents.
const mine = allocationRow('ITSA4', stock, {
  sector: 'Bancos',
  sectorSource: InvestmentSectorSource.AUTO,
});
const peer = allocationRow('BBAS3', stock, {
  sector: 'bâncos',
  sectorSource: InvestmentSectorSource.MANUAL,
});
const other = allocationRow('WEGE3', stock, { sector: 'Energia' });
const quotes = allocationContext(['ITSA4', 'BBAS3', 'WEGE3']);

function input(overrides: Partial<ReviewContextInput> = {}): ReviewContextInput {
  return {
    history: [],
    incomes: [],
    quotes,
    rows: [mine, peer, other],
    settings: undefined,
    targetId: mine.id,
    targets: [],
    twelveMonthsAgo: '2025-12-22',
    ...overrides,
  };
}

describe('concentration', () => {
  it('SHOULD give the shares AND the room under both limits (positive)', () => {
    const { concentration } = buildReviewContext(
      input({
        settings: { maxAssetPortfolioBp: 4000, maxAssets: 2, minBlockCents: 0 },
        targets: [{ assetClass: stock, maxAssetInClassBp: 5000, targetBp: 10_000 }],
      }),
    );

    expect(concentration).toMatchObject({
      classBp: 3333,
      classRoomCents: 52_650,
      idealInClassBp: 3333,
      maxClassBp: 5000,
      maxPortfolioBp: 4000,
      portfolioBp: 3333,
      portfolioRoomCents: 21_060,
    });
  });

  it('SHOULD give a negative room WHEN the asset is over the limit', () => {
    const { concentration } = buildReviewContext(
      input({ settings: { maxAssetPortfolioBp: 2000, maxAssets: 2, minBlockCents: 0 } }),
    );

    expect(concentration.portfolioRoomCents).toBe(-42_120);
  });

  it('SHOULD return null limits and room WHEN there is no limit, and no ideal without a closed score', () => {
    const { concentration } = buildReviewContext(input());

    expect(concentration).toMatchObject({
      classRoomCents: null,
      maxClassBp: null,
      maxPortfolioBp: null,
      portfolioRoomCents: null,
    });
  });
});

describe('class', () => {
  it('SHOULD carry the target, the gap AND the status', () => {
    const { assetClass } = buildReviewContext(
      input({ targets: [{ assetClass: stock, targetBp: 10_000 }] }),
    );

    expect(assetClass).toMatchObject({
      assetClass: stock,
      currentBp: 10_000,
      status: 'ON_TARGET',
      targetBp: 10_000,
    });
  });

  it('SHOULD answer NO_TARGET with null target and gap, and the class share of the portfolio', () => {
    const { assetClass } = buildReviewContext(input());

    expect(assetClass).toEqual({
      assetClass: stock,
      currentBp: 10_000,
      gapCents: null,
      status: 'NO_TARGET',
      targetBp: null,
    });
  });
});

describe('sector', () => {
  it('SHOULD compare ignoring case and accents in sameSector, assetCount AND the sector share', () => {
    const { sector, topPositions } = buildReviewContext(input());

    expect(sector).toMatchObject({
      assetCount: 2,
      name: 'Bancos',
      portfolioBp: 6667,
      source: 'AUTO',
    });
    expect(topPositions.map((item) => [item.ticker, item.sameSector])).toEqual([
      ['BBAS3', true],
      ['ITSA4', true],
      ['WEGE3', false],
    ]);
  });

  it('SHOULD list the sectors the owner uses once each, sorted', () => {
    const { sector } = buildReviewContext(input());

    expect(sector.ownerSectors).toEqual(['Bancos', 'Energia']);
  });

  it('SHOULD answer name null, zero counts AND no sameSector WHEN the asset has no sector', () => {
    const bare = allocationRow('ITSA4', stock);
    const { sector, topPositions } = buildReviewContext(
      input({ rows: [bare, peer, other], targetId: bare.id }),
    );

    expect(sector).toMatchObject({ assetCount: 0, name: null, portfolioBp: 0, source: null });
    expect(sector.ownerSectors).toEqual(['bâncos', 'Energia']);
    expect(topPositions.every((item) => !item.sameSector)).toBe(true);
  });

  it('SHOULD list at most five positions, largest first, ties by ticker', () => {
    const rows = ['AAA3', 'BBB3', 'CCC3', 'DDD3', 'EEE3', 'FFF3'].map((ticker) =>
      allocationRow(ticker, stock),
    );
    const { topPositions } = buildReviewContext(
      input({
        quotes: allocationContext(['AAA3', 'BBB3', 'CCC3', 'DDD3', 'EEE3', 'FFF3']),
        rows,
        targetId: rows[5]?.id as string,
      }),
    );

    expect(topPositions.map((item) => item.ticker)).toEqual([
      'AAA3',
      'BBB3',
      'CCC3',
      'DDD3',
      'EEE3',
    ]);
  });
});

describe('price', () => {
  it('SHOULD give the prices, the 12 month change, the incomes AND the yield on cost', () => {
    const { price } = buildReviewContext(
      input({
        history: [
          {
            close: Decimal8.parse('9'),
            date: '2025-12-19',
            market: QuoteMarket.B3,
            source: QuoteSource.BRAPI,
            ticker: 'ITSA4',
          },
        ],
        incomes: [{ currency: 'BRL', netAmount: 3120 }],
      }),
    );

    expect(price).toEqual({
      averagePriceCents: 1000,
      change12mBp: 1700,
      incomes12mCents: 3120,
      resultBp: 530,
      unitPriceCents: 1053,
      yieldOnCostBp: 312,
    });
  });

  it('SHOULD answer null change WHEN there is no history on or before the reference day', () => {
    const { price } = buildReviewContext(
      input({
        history: [
          {
            close: Decimal8.parse('9'),
            date: '2026-01-05',
            market: QuoteMarket.B3,
            source: QuoteSource.BRAPI,
            ticker: 'ITSA4',
          },
        ],
        incomes: [],
      }),
    );

    expect(price.change12mBp).toBeNull();
    expect(price.incomes12mCents).toBe(0);
  });

  it('SHOULD use the latest close on or before the reference day AND ignore a zero close', () => {
    function close(date: string, value: string) {
      return {
        close: Decimal8.parse(value),
        date,
        market: QuoteMarket.B3,
        source: QuoteSource.BRAPI,
        ticker: 'ITSA4',
      };
    }

    const latest = buildReviewContext(
      input({ history: [close('2025-12-01', '5'), close('2025-12-19', '9')] }),
    );
    const zero = buildReviewContext(input({ history: [close('2025-12-19', '0')] }));

    expect(latest.price.change12mBp).toBe(1700);
    expect(zero.price.change12mBp).toBeNull();
  });

  it('SHOULD answer null incomes WHEN the incomes were not read OR a currency has no rate', () => {
    const unread = buildReviewContext(input({ incomes: null }));
    const unknown = buildReviewContext(
      input({ incomes: [{ currency: 'EUR', netAmount: 100 } as never] }),
    );

    expect(unread.price.incomes12mCents).toBeNull();
    expect(unread.price.yieldOnCostBp).toBeNull();
    expect(unknown.price.incomes12mCents).toBeNull();
  });

  it('SHOULD answer only the result for fixed income and private assets', () => {
    const private1 = allocationRow('PRV1', InvestmentAssetClass.PRIVATE);
    const { price } = buildReviewContext(
      input({ incomes: null, rows: [private1], targetId: private1.id }),
    );

    expect(price).toEqual({
      averagePriceCents: null,
      change12mBp: null,
      incomes12mCents: null,
      resultBp: 0,
      unitPriceCents: null,
      yieldOnCostBp: null,
    });
  });

  it('SHOULD show a USD asset in BRL at the stored rate AND null without a rate', () => {
    const usd = allocationRow('AAPL', InvestmentAssetClass.FOREIGN_STOCK, { currency: 'USD' });
    const context = {
      ...emptyContext(new Date('2026-11-04T18:00:00Z')),
      quotes: new Map([
        [
          quoteKey('US', 'AAPL'),
          quoteFixture({
            currency: 'USD',
            market: QuoteMarket.US,
            price: Decimal8.parse('200'),
            ticker: 'AAPL',
          }),
        ],
      ]),
    };
    const withRate = buildReviewContext(
      input({
        incomes: [{ currency: 'USD', netAmount: 1000 }],
        quotes: {
          ...context,
          fx: {
            pair: 'USDBRL',
            quotedAt: new Date('2026-11-04T16:00:00Z'),
            rate: '5',
            source: 'TEST',
          },
        },
        rows: [usd],
        targetId: usd.id,
      }),
    );
    const withoutRate = buildReviewContext(
      input({
        incomes: [{ currency: 'USD', netAmount: 1000 }],
        quotes: context,
        rows: [usd],
        targetId: usd.id,
      }),
    );

    expect(withRate.price.unitPriceCents).toBe(100_000);
    expect(withRate.price.incomes12mCents).toBe(5000);
    expect(withoutRate.price.unitPriceCents).toBeNull();
    expect(withoutRate.price.incomes12mCents).toBeNull();
  });
});

describe('quotes', () => {
  it('SHOULD carry the oldest stored quote time AND the stale flag', () => {
    const { quotes: result } = buildReviewContext(input());

    expect(result.asOf).toEqual(new Date('2026-11-04T16:00:00Z'));
    expect(typeof result.stale).toBe('boolean');
  });

  it('SHOULD never throw for an owner with a closed position AND no quote', () => {
    const closed = allocationRow('ITSA4', stock, { operations: [] });
    const result = buildReviewContext(
      input({ quotes: emptyContext(), rows: [closed], targetId: closed.id }),
    );

    expect(result.concentration.portfolioBp).toBe(0);
    expect(result.topPositions).toEqual([]);
    expect(result.price.unitPriceCents).toBeNull();
  });

  it('SHOULD refuse an asset that is not among the rows', () => {
    expect(() => buildReviewContext(input({ targetId: 'missing' }))).toThrow();
  });
});
