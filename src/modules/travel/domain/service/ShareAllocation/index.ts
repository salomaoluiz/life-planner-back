import { TripShareMode } from '@travel/domain/enum';

export interface AllocationInput {
  amount: number;
  mode: TripShareMode;
  // The travelers of the payer's group: leftover cents go to them first.
  payerGroupTravelerIds: string[];
  people: ({ position: number } & SharePersonInput)[];
}
export interface SharePersonInput {
  amount?: null | number;
  travelerId: string;
  weight?: null | number;
}
export type ShareRefusal =
  | { actual: number; code: 'SHARE_AMOUNTS_MISMATCH'; expected: number }
  | { code: 'SHARE_NO_PARTICIPANTS' }
  | { code: 'SHARE_TRAVELER_INVALID' };

export const MIN_WEIGHT = 0.1;
export const MAX_WEIGHT = 99.9;

// Spec 159 FR 8, 9: the target's BRL amount split in cents by the largest-remainder method. The parts always sum to
// the amount. In AMOUNTS mode the typed amounts are the parts when they close, else they act as weights.
export function allocate(input: AllocationInput): { part: number; travelerId: string }[] {
  const ordered = [...input.people].sort((a, b) => a.position - b.position);

  if (ordered.length === 0) {
    return [];
  }

  if (
    input.mode === TripShareMode.AMOUNTS &&
    ordered.reduce((sum, person) => sum + (person.amount ?? 0), 0) === input.amount
  ) {
    return ordered.map((person) => ({ part: person.amount ?? 0, travelerId: person.travelerId }));
  }

  const weights = ordered.map((person) => toWeight(input.mode, person));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const sign = input.amount < 0 ? -1 : 1;
  const absolute = Math.abs(input.amount);
  const exact = weights.map((weight) => (absolute * weight) / total);
  const parts = exact.map((value) => Math.floor(value));
  let left = absolute - parts.reduce((sum, part) => sum + part, 0);
  const payerGroup = new Set(input.payerGroupTravelerIds);
  const ranking = exact
    .map((value, index) => ({ fraction: value - Math.floor(value), index }))
    .sort((a, b) => {
      if (Math.abs(a.fraction - b.fraction) > 1e-9) {
        return b.fraction - a.fraction;
      }

      const aPayer = payerGroup.has(ordered[a.index].travelerId) ? 0 : 1;
      const bPayer = payerGroup.has(ordered[b.index].travelerId) ? 0 : 1;

      return aPayer - bPayer || a.index - b.index;
    });

  // Equal fractions go to the payer's group first (by position), then to the first participant.
  for (const { index } of ranking) {
    if (left === 0) {
      break;
    }

    parts[index] += 1;
    left -= 1;
  }

  return ordered.map((person, index) => ({
    part: parts[index] === 0 ? 0 : sign * parts[index],
    travelerId: person.travelerId,
  }));
}

function toWeight(mode: TripShareMode, person: SharePersonInput): number {
  if (mode === TripShareMode.WEIGHTS) {
    return person.weight ?? 1;
  }
  if (mode === TripShareMode.AMOUNTS) {
    return person.amount ?? 0;
  }

  return 1;
}

// Spec 159 FR 8: what a write must satisfy before it is stored.
export function checkShare(input: {
  amount: number;
  mode: TripShareMode;
  people: SharePersonInput[];
  validTravelerIds: string[];
}): null | ShareRefusal {
  if (input.people.length === 0) {
    return { code: 'SHARE_NO_PARTICIPANTS' };
  }

  const valid = new Set(input.validTravelerIds);
  const seen = new Set<string>();

  for (const person of input.people) {
    if (!valid.has(person.travelerId) || seen.has(person.travelerId)) {
      return { code: 'SHARE_TRAVELER_INVALID' };
    }

    seen.add(person.travelerId);

    if (
      input.mode === TripShareMode.WEIGHTS &&
      (person.weight === undefined ||
        person.weight === null ||
        person.weight < MIN_WEIGHT ||
        person.weight > MAX_WEIGHT)
    ) {
      return { code: 'SHARE_TRAVELER_INVALID' };
    }
  }

  if (input.mode === TripShareMode.AMOUNTS) {
    const actual = input.people.reduce((sum, person) => sum + (person.amount ?? 0), 0);

    if (actual !== input.amount) {
      return { actual, code: 'SHARE_AMOUNTS_MISMATCH', expected: input.amount };
    }
  }

  return null;
}
