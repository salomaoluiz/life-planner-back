import { InvestmentAssetClass } from '@investment/domain/enum';
import {
  ALLOCATION_CLASS_ORDER,
  AllocationTarget,
  effectiveScore,
} from '@investment/domain/service/AllocationView';

// Spec 139 FR 11: these classes are recommended as a class (no asset is picked).
const CLASS_ONLY: InvestmentAssetClass[] = [
  InvestmentAssetClass.FIXED_INCOME,
  InvestmentAssetClass.PRIVATE,
];
// FR 12.3: blocks are rounded to R$ 100.
const ROUND_CENTS = 10_000;

export interface ContributionPlan {
  after: PlannedAfter[];
  blocks: PlannedBlock[];
  notices: PlannerNotice[];
}
export interface PlannedAfter {
  afterBp: number;
  assetClass: InvestmentAssetClass;
  currentBp: number;
  targetBp: number;
}
export interface PlannedBlock {
  amountCents: number;
  assetClass: InvestmentAssetClass;
  assetId?: string;
  kind: 'ASSET' | 'CLASS';
  name?: string;
  reason: { assetGapCents?: number; classCurrentBp: number; classTargetBp: number };
  score?: number;
  ticker?: null | string;
}
export interface PlannerAsset {
  assetClass: InvestmentAssetClass;
  assetId: string;
  name: string;
  score: null | number;
  ticker: null | string;
  valueCents: number;
}
export interface PlannerInput {
  amountCents: number;
  assets: PlannerAsset[];
  maxAssets: number;
  minBlockCents: number;
  targets: AllocationTarget[];
}
export type PlannerNotice =
  | { assetClass: InvestmentAssetClass; code: 'CLASS_WITHOUT_ELIGIBLE_ASSET' }
  | { code: 'NO_ELIGIBLE_TARGET' };

// Spec 139 FR 9-16: at most `maxAssets` large blocks that close the biggest gaps; never sells.
export function planContribution(input: PlannerInput): ContributionPlan {
  const state = new PlannerState(input);
  const notices: PlannerNotice[] = state.targets
    .filter(
      (target) =>
        !CLASS_ONLY.includes(target.assetClass) &&
        state.classGap(target) > 0 &&
        state.eligibleAssets(target.assetClass).length === 0,
    )
    .map((target) => ({ assetClass: target.assetClass, code: 'CLASS_WITHOUT_ELIGIBLE_ASSET' }));
  const blocks: PlannedBlock[] = [];
  let remaining = input.amountCents;

  while (remaining > 0 && blocks.length < input.maxAssets) {
    const [target] = state.candidates();

    if (!target) {
      break;
    }

    const picked = CLASS_ONLY.includes(target.assetClass)
      ? undefined
      : pickAsset(
          state.eligibleAssets(target.assetClass),
          input.assets,
          state.ideal(target),
          state,
        );
    const gap = picked ? picked.gap : state.classGap(target);
    const reason = {
      classCurrentBp: state.currentBp(target.assetClass),
      classTargetBp: target.targetBp,
    };

    state.markPicked(target.assetClass, picked?.asset.assetId);

    const isLast = blocks.length + 1 >= input.maxAssets || state.candidates().length === 0;
    const amountCents = isLast ? remaining : blockAmount(gap, input.minBlockCents, remaining);

    state.allocate(target.assetClass, amountCents, picked?.asset.assetId);
    remaining -= amountCents;
    blocks.push(
      picked
        ? {
            amountCents,
            assetClass: target.assetClass,
            assetId: picked.asset.assetId,
            kind: 'ASSET',
            name: picked.asset.name,
            reason: { ...reason, assetGapCents: Math.round(picked.gap) },
            score: effectiveScore(picked.asset.score),
            ticker: picked.asset.ticker,
          }
        : { amountCents, assetClass: target.assetClass, kind: 'CLASS', reason },
    );
  }

  if (blocks.length === 0 && input.amountCents > 0) {
    notices.push({ code: 'NO_ELIGIBLE_TARGET' });
  }

  return {
    after: state.targets.map((target) => ({
      afterBp: state.afterBp(target.assetClass),
      assetClass: target.assetClass,
      currentBp: state.currentBp(target.assetClass),
      targetBp: target.targetBp,
    })),
    blocks,
    notices,
  };
}

// The money already given to classes and assets while the blocks are chosen.
class PlannerState {
  private readonly after: number;
  private readonly allocatedByAsset = new Map<string, number>();
  private readonly allocatedByClass = new Map<InvestmentAssetClass, number>();
  private readonly pickedAssets = new Set<string>();
  private readonly pickedClasses = new Set<InvestmentAssetClass>();
  private readonly reference: number;

  readonly targets: AllocationTarget[];

  constructor(private readonly input: PlannerInput) {
    this.targets = [...input.targets].sort(
      (a, b) =>
        ALLOCATION_CLASS_ORDER.indexOf(a.assetClass) - ALLOCATION_CLASS_ORDER.indexOf(b.assetClass),
    );
    this.reference = this.targets.reduce((sum, target) => sum + this.valueOf(target.assetClass), 0);
    this.after = this.reference + input.amountCents;
  }

  afterBp(assetClass: InvestmentAssetClass): number {
    if (this.after === 0) {
      return 0;
    }

    const value = this.valueOf(assetClass) + (this.allocatedByClass.get(assetClass) ?? 0);

    return Math.round((value / this.after) * 10_000);
  }

  allocate(assetClass: InvestmentAssetClass, cents: number, assetId?: string): void {
    this.allocatedByClass.set(assetClass, (this.allocatedByClass.get(assetClass) ?? 0) + cents);
    if (assetId) {
      this.allocatedByAsset.set(assetId, cents);
    }
  }

  allocatedTo(assetId: string): number {
    return this.allocatedByAsset.get(assetId) ?? 0;
  }

  candidates(): AllocationTarget[] {
    return this.targets
      .filter((target) =>
        CLASS_ONLY.includes(target.assetClass)
          ? !this.pickedClasses.has(target.assetClass)
          : this.eligibleAssets(target.assetClass).length > 0,
      )
      .filter((target) => this.classGap(target) > 0)
      .sort(
        (a, b) =>
          this.classGap(b) - this.classGap(a) ||
          b.targetBp - a.targetBp ||
          ALLOCATION_CLASS_ORDER.indexOf(a.assetClass) -
            ALLOCATION_CLASS_ORDER.indexOf(b.assetClass),
      );
  }

  classGap(target: AllocationTarget): number {
    return (
      this.ideal(target) -
      (this.valueOf(target.assetClass) + (this.allocatedByClass.get(target.assetClass) ?? 0))
    );
  }

  currentBp(assetClass: InvestmentAssetClass): number {
    return this.reference === 0
      ? 0
      : Math.round((this.valueOf(assetClass) / this.reference) * 10_000);
  }

  eligibleAssets(assetClass: InvestmentAssetClass): PlannerAsset[] {
    return this.input.assets.filter(
      (asset) =>
        asset.assetClass === assetClass &&
        effectiveScore(asset.score) > 0 &&
        !this.pickedAssets.has(asset.assetId),
    );
  }

  ideal(target: AllocationTarget): number {
    return (this.after * target.targetBp) / 10_000;
  }

  markPicked(assetClass: InvestmentAssetClass, assetId?: string): void {
    if (assetId) {
      this.pickedAssets.add(assetId);
    } else {
      this.pickedClasses.add(assetClass);
    }
  }

  private valueOf(assetClass: InvestmentAssetClass): number {
    return this.input.assets
      .filter((asset) => asset.assetClass === assetClass)
      .reduce((sum, asset) => sum + asset.valueCents, 0);
  }
}

// FR 12.3: the gap clamped to [M, R], rounded to R$ 100 (half up), never below M nor above R; below M the whole
// amount is one block (FR 13).
function blockAmount(gap: number, minBlockCents: number, remaining: number): number {
  if (remaining <= minBlockCents) {
    return remaining;
  }

  const clamped = Math.min(Math.max(gap, minBlockCents), remaining);
  const rounded = Math.floor(clamped / ROUND_CENTS + 0.5) * ROUND_CENTS;
  const block = Math.min(remaining, Math.max(rounded, minBlockCents));

  // The rest never becomes a block below the minimum.
  return block <= 0 || remaining - block < minBlockCents ? remaining : block;
}
// FR 12.2: the asset furthest below its ideal value (ties: higher score, then ticker/name).
function pickAsset(
  eligible: PlannerAsset[],
  all: PlannerAsset[],
  classIdeal: number,
  state: PlannerState,
): { asset: PlannerAsset; gap: number } | undefined {
  const scoreSum = all
    .filter((asset) => asset.assetClass === eligible[0]?.assetClass)
    .reduce((sum, asset) => sum + effectiveScore(asset.score), 0);
  const [best] = eligible
    .map((asset) => ({
      asset,
      gap:
        (classIdeal * effectiveScore(asset.score)) / scoreSum -
        (asset.valueCents + state.allocatedTo(asset.assetId)),
    }))
    .sort(
      (a, b) =>
        b.gap - a.gap ||
        effectiveScore(b.asset.score) - effectiveScore(a.asset.score) ||
        (a.asset.ticker ?? a.asset.name).localeCompare(b.asset.ticker ?? b.asset.name),
    );

  return best;
}
