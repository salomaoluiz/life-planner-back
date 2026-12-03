import { toAssetView } from '@investment/application/service/AssetView';
import { toHolding } from '@investment/application/service/HomeSummary';
import { QuoteContext } from '@investment/application/service/QuoteContext';
import { AssetListRow } from '@investment/domain/entity/AssetEntity';
import { ReviewSnapshot } from '@investment/domain/entity/ReviewEntity';

// Spec 141 FR 15 and 18: the asset numbers of the asset view (109 `toAssetView` + `toHolding`) in BRL cents.
export interface ReviewAssetNumbers {
  assetClass: string;
  assetId: string;
  currency: string;
  name: string;
  snapshot: ReviewSnapshot;
  stale: boolean;
  ticker: null | string;
}
export interface ReviewNumbers {
  assets: Map<string, ReviewAssetNumbers>;
  quotes: { asOf: Date | null; stale: boolean };
}

function basisPoints(part: number, whole: number): null | number {
  return whole === 0 ? null : Math.round((part / whole) * 10_000);
}

// The share of the portfolio counts the open positions of the owner (139 rules); a closed position counts zero.
export function toReviewNumbers(rows: AssetListRow[], context: QuoteContext): ReviewNumbers {
  const fxRate = context.fx?.rate ?? null;
  const entries = rows.map((row) => {
    const view = toAssetView(row, context);

    return { holding: toHolding(view, fxRate), view };
  });
  const total = entries.reduce((sum, entry) => sum + (entry.holding?.currentCents ?? 0), 0);
  const assets = new Map<string, ReviewAssetNumbers>();
  let asOf: Date | null = null;
  let stale = false;

  for (const { holding, view } of entries) {
    const current = holding?.currentCents ?? 0;
    const cost = holding?.costCents ?? 0;
    const price = view.position.currentUnitPrice;

    if (holding?.quotedAt && (asOf === null || holding.quotedAt < asOf)) {
      asOf = holding.quotedAt;
    }

    stale = stale || (holding?.stale ?? false);
    assets.set(view.asset.id, {
      assetClass: view.asset.assetClass,
      assetId: view.asset.id,
      currency: view.asset.currency,
      name: view.asset.name,
      snapshot: {
        costCents: cost,
        currency: view.asset.currency,
        currentValueCents: current,
        portfolioBp: basisPoints(current, total),
        quantity: view.position.quantity.toFixed8(),
        quoteAsOf: holding?.quotedAt ?? null,
        resultBp: cost > 0 ? basisPoints(current - cost, cost) : null,
        score: view.asset.score,
        unitPriceCents:
          price && !view.fixedIncome ? Math.round(Number(price.toFixed8()) * 100) : null,
      },
      stale: holding?.stale ?? false,
      ticker: view.asset.ticker,
    });
  }

  return { assets, quotes: { asOf, stale } };
}
