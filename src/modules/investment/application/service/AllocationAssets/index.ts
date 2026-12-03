import { ForbiddenException } from '@nestjs/common';

import { toAssetView } from '@investment/application/service/AssetView';
import { toHolding } from '@investment/application/service/HomeSummary';
import { QuoteContext } from '@investment/application/service/QuoteContext';
import { AssetListRow } from '@investment/domain/entity/AssetEntity';
import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { AllocationAssetInput } from '@investment/domain/service/AllocationView';

// Spec 139 FR 4: the value of an open asset in BRL cents, with the price a purchase would use.
export interface AllocationAsset extends AllocationAssetInput {
  unitPrice: { asOf: null | string; currency: string; value: string } | null;
}
export interface AllocationAssets {
  assets: AllocationAsset[];
  fxRate: null | string;
  quotes: { asOf: Date | null; stale: boolean };
}

// FR 4: the same numbers as the home summary (`toAssetView` + `toHolding`); closed positions are left out.
export function toAllocationAssets(rows: AssetListRow[], context: QuoteContext): AllocationAssets {
  const fxRate = context.fx?.rate ?? null;
  const assets: AllocationAsset[] = [];
  let asOf: Date | null = null;
  let stale = false;

  for (const row of rows) {
    const view = toAssetView(row, context);
    const holding = toHolding(view, fxRate);

    if (!holding) {
      continue;
    }
    if (holding.quotedAt && (asOf === null || holding.quotedAt < asOf)) {
      asOf = holding.quotedAt;
    }
    stale = stale || holding.stale;

    const price = view.position.currentUnitPrice;

    assets.push({
      assetClass: view.asset.assetClass,
      assetId: view.asset.id,
      currency: view.asset.currency,
      name: view.asset.name,
      score: view.asset.score,
      ticker: view.asset.ticker,
      unitPrice: price
        ? {
            asOf: view.position.currentValueDate,
            currency: view.asset.currency,
            value: price.toFixed8(),
          }
        : null,
      valueCents: holding.currentCents,
    });
  }

  return { assets, fxRate, quotes: { asOf, stale } };
}

// The owner behind an `ownerId` the caller can reach (self or a family they belong to), else 403.
export function resolveOwner(accessibleOwners: OwnerAccess[], ownerId: string): OwnerAccess {
  const access = accessibleOwners.find((item) => item.ownerId === ownerId);

  if (!access) {
    throw new ForbiddenException('You cannot read this owner');
  }

  return access;
}
