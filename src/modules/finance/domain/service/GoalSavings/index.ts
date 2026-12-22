import { countedValue } from '@shared/domain/service/SavingsMath';

export interface CameInInput {
  // Cents still free under the cap at the start of the month; null/undefined without a cap.
  capFreeAtStart?: null | number;
  // The BUY operations of an asset dated in the month (gross, BRL cents).
  assetBuyGross: number;
  kind: GoalSourceKind;
  mode?: GoalSourceMode | null;
  // Paid INCOME rows of an account in the month (transfer-in rows included, balance adjustments excluded).
  paidInflows: number;
  // Paid transfer-in rows from accounts that are not sources of the goal.
  transferInFromOutside: number;
}
export interface CountSourceInput {
  // `SINCE_START` only: the balance stored when the source was added (cents).
  baseline?: null | number;
  cap?: null | number;
  kind: GoalSourceKind;
  mode?: GoalSourceMode | null;
  rateMissing?: boolean;
  // The raw value of the source on the day: paid balance of an account, position value of an asset (BRL cents).
  value: number;
}
export type GoalSourceKind = 'ACCOUNT' | 'ASSET';
export type GoalSourceMode = 'SINCE_START' | 'WHOLE_BALANCE';
export interface Overlap {
  goalId?: string;
  name: string;
  sourceId: string;
  sourceKind: GoalSourceKind;
  tripId?: string;
}
export interface OverlapCandidate {
  capped: boolean;
  goalId?: string;
  id: string;
  kind: GoalSourceKind;
  name: string;
  tripId?: string;
  // The whole value counts (`WHOLE_BALANCE` account or an asset).
  useWhole: boolean;
}
export interface OverlapSubject {
  capped: boolean;
  id: string;
  kind: GoalSourceKind;
  useWhole: boolean;
}

// Spec 168 FR 4: the default mode of an account source: new money only for a checking account.
export function defaultModeOf(accountType: string): GoalSourceMode {
  return accountType === 'CHECKING' ? 'SINCE_START' : 'WHOLE_BALANCE';
}
// Spec 168 FR 4-5: what a source counts. Assets and `WHOLE_BALANCE` accounts count the whole value; `SINCE_START`
// counts `max(0, value - baseline)`; a negative value counts 0 and then the cap applies.
export function countSource(input: CountSourceInput): number {
  const sinceStart = input.kind === 'ACCOUNT' && input.mode === 'SINCE_START';
  const value = sinceStart ? input.value - (input.baseline ?? 0) : input.value;

  return countedValue({ cap: input.cap ?? null, rateMissing: input.rateMissing ?? false, value });
}

function rawCameIn(input: CameInInput): number {
  if (input.kind === 'ASSET') {
    return input.assetBuyGross;
  }

  return input.mode === 'SINCE_START' ? input.transferInFromOutside : input.paidInflows;
}
// Spec 168 FR 7: what came into a source this month. With a cap only what was still free at the start counts.
export function cameInOf(input: CameInInput): number {
  const raw = rawCameIn(input);
  const positive = Math.max(0, raw);

  return input.capFreeAtStart === undefined || input.capFreeAtStart === null
    ? positive
    : Math.min(positive, Math.max(0, input.capFreeAtStart));
}
// Cents of the cap still free when the month started, given the counted value at that moment (before the cap).
export function capFreeOf(cap: null | number | undefined, countedAtStart: number): null | number {
  return cap === null || cap === undefined ? null : Math.max(0, cap - Math.max(0, countedAtStart));
}
// Spec 168 FR 6: the other sources (goals of the owner and trip goals) on the same account or asset. The warning is
// shown on a source that counts the whole value without a cap; a cap on it dismisses the warning.
export function overlapsOf(subject: OverlapSubject, others: OverlapCandidate[]): Overlap[] {
  if (!subject.useWhole || subject.capped) {
    return [];
  }

  return others
    .filter((other) => other.kind === subject.kind && other.id === subject.id)
    .map((other) => ({
      ...(other.goalId ? { goalId: other.goalId } : {}),
      name: other.name,
      sourceId: subject.id,
      sourceKind: subject.kind,
      ...(other.tripId ? { tripId: other.tripId } : {}),
    }));
}
export function savedOf(counted: number[]): number {
  return counted.reduce((sum, value) => sum + value, 0);
}
