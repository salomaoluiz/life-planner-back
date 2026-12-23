import { InvestmentAssetClass } from '@investment/domain/enum';

// Spec 139: the 5 classes in this order (the enum order of the database).
export const ALLOCATION_CLASS_ORDER: InvestmentAssetClass[] = [
  InvestmentAssetClass.BR_STOCK,
  InvestmentAssetClass.BR_REIT,
  InvestmentAssetClass.FOREIGN_STOCK,
  InvestmentAssetClass.FIXED_INCOME,
  InvestmentAssetClass.PRIVATE,
];
// FR 6: an asset without score counts as 50.
export const DEFAULT_SCORE = 50;
// FR 5: a class is BELOW/ABOVE its target from 1 p.p. of difference.
export const ON_TARGET_TOLERANCE_BP = 100;

export interface AllocationAssetInput {
  assetClass: InvestmentAssetClass;
  assetId: string;
  currency: string;
  name: string;
  score: null | number;
  ticker: null | string;
  valueCents: number;
}
export interface AllocationAssetView extends AllocationAssetInput {
  currentInClassBp: number;
  effectiveScore: number;
  idealInClassBp: number;
}
export interface AllocationClassView {
  assetClass: InvestmentAssetClass;
  currentBp: null | number;
  gapCents: null | number;
  // Spec 170: optional limit of one asset in this class (basis points), null when none.
  maxAssetInClassBp: null | number;
  status: AllocationStatus;
  targetBp: null | number;
  valueCents: number;
}
export type AllocationStatus = 'ABOVE' | 'BELOW' | 'NO_TARGET' | 'ON_TARGET';
export interface AllocationTarget {
  assetClass: InvestmentAssetClass;
  maxAssetInClassBp?: null | number;
  targetBp: number;
}
export interface AllocationView {
  assets: AllocationAssetView[];
  classes: AllocationClassView[];
  outsideCents: number;
  referenceTotalCents: number;
}

export function effectiveScore(score: null | number): number {
  return score ?? DEFAULT_SCORE;
}

function classValueOf(assets: AllocationAssetInput[], assetClass: InvestmentAssetClass): number {
  return assets
    .filter((asset) => asset.assetClass === assetClass)
    .reduce((sum, asset) => sum + asset.valueCents, 0);
}
function statusOf(difference: number, referenceTotalCents: number): AllocationStatus {
  if (referenceTotalCents === 0 || Math.abs(difference) < ON_TARGET_TOLERANCE_BP) {
    return 'ON_TARGET';
  }

  return difference > 0 ? 'BELOW' : 'ABOVE';
}

// Spec 139 FR 3-7: classes without a target are outside every percentage; the ideal weight of an asset is its
// effective score over the sum of the scores of its class.
export function buildAllocationView(input: {
  assets: AllocationAssetInput[];
  targets: AllocationTarget[];
}): AllocationView {
  const targetOf = new Map(input.targets.map((target) => [target.assetClass, target.targetBp]));
  const limitOf = new Map(
    input.targets.map((target) => [target.assetClass, target.maxAssetInClassBp ?? null]),
  );
  const valueOf = classValueOf.bind(null, input.assets);
  const referenceTotalCents = ALLOCATION_CLASS_ORDER.filter((item) => targetOf.has(item)).reduce(
    (sum, item) => sum + valueOf(item),
    0,
  );
  const totalValue = ALLOCATION_CLASS_ORDER.reduce((sum, item) => sum + valueOf(item), 0);

  const classes = ALLOCATION_CLASS_ORDER.map((assetClass): AllocationClassView => {
    const valueCents = valueOf(assetClass);
    const targetBp = targetOf.get(assetClass);

    if (targetBp === undefined) {
      return {
        assetClass,
        currentBp: null,
        gapCents: null,
        maxAssetInClassBp: null,
        status: 'NO_TARGET',
        targetBp: null,
        valueCents,
      };
    }

    const currentBp =
      referenceTotalCents === 0 ? 0 : Math.round((valueCents / referenceTotalCents) * 10_000);
    const difference = targetBp - currentBp;

    return {
      assetClass,
      currentBp,
      gapCents: Math.round((targetBp * referenceTotalCents) / 10_000) - valueCents,
      maxAssetInClassBp: limitOf.get(assetClass) ?? null,
      status: statusOf(difference, referenceTotalCents),
      targetBp,
      valueCents,
    };
  });

  const assets = input.assets.map((asset): AllocationAssetView => {
    const peers = input.assets.filter((item) => item.assetClass === asset.assetClass);
    const scoreSum = peers.reduce((sum, item) => sum + effectiveScore(item.score), 0);
    const classValue = valueOf(asset.assetClass);

    return {
      ...asset,
      currentInClassBp: classValue === 0 ? 0 : Math.round((asset.valueCents / classValue) * 10_000),
      effectiveScore: effectiveScore(asset.score),
      idealInClassBp:
        scoreSum === 0 ? 0 : Math.round((effectiveScore(asset.score) / scoreSum) * 10_000),
    };
  });

  return { assets, classes, outsideCents: totalValue - referenceTotalCents, referenceTotalCents };
}
