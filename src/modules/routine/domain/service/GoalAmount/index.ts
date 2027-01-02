import {
  GOAL_CHIP_MULTIPLIERS,
  GOAL_MAX_AMOUNT,
  GOAL_UNIT_LABEL_MAX,
  RoutineGoalUnit,
} from '@routine/domain/enum';

// Spec 191 FR 1: amounts travel inside the back as integer hundredths ("cents"), so 2.5 + 0.1 + 0.2 sums exactly and never drifts.
const INTEGER_UNITS: ReadonlySet<RoutineGoalUnit> = new Set([
  RoutineGoalUnit.GLASSES,
  RoutineGoalUnit.ML,
  RoutineGoalUnit.PAGES,
  RoutineGoalUnit.STEPS,
  RoutineGoalUnit.TIMES,
]);

export type AmountParse = { cents: number; ok: true } | { ok: false; reason: 'RANGE' | 'SCALE' };

// Up to 2 decimals cannot be kept as a float exactly: the value is read through its decimal text. null = not a number, NaN = more
// than 2 decimals (or a form this text reader does not take), a negative value answers -1 (refused as RANGE).
function chips(stepCents: number): number[] {
  return GOAL_CHIP_MULTIPLIERS.map((multiplier) => toNumber(stepCents * multiplier));
}
function parse(value: unknown, unit: RoutineGoalUnit): AmountParse {
  const cents = toCents(value);

  if (cents === null) {
    return { ok: false, reason: 'RANGE' };
  }

  if (Number.isNaN(cents)) {
    return { ok: false, reason: 'SCALE' };
  }

  if (cents <= 0 || cents > GOAL_MAX_AMOUNT * 100) {
    return { ok: false, reason: 'RANGE' };
  }

  if (scaleFor(unit) === 0 && cents % 100 !== 0) {
    return { ok: false, reason: 'SCALE' };
  }

  return { cents, ok: true };
}
function scaleFor(unit: RoutineGoalUnit): 0 | 2 {
  return INTEGER_UNITS.has(unit) ? 0 : 2;
}
function toCents(value: unknown): null | number {
  let text = '';

  if (typeof value === 'number') {
    text = String(value);
  } else if (typeof value === 'string') {
    text = value.trim();
  }

  if (text.startsWith('-') && /^-\d+(\.\d+)?$/.test(text)) {
    return -1;
  }

  if (!/^\d+(\.\d+)?$/.test(text)) {
    return typeof value === 'number' && Number.isFinite(value) ? Number.NaN : null;
  }

  const [whole, fraction = ''] = text.split('.');

  if (fraction.replace(/0+$/, '').length > 2) {
    return Number.NaN;
  }

  return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
}
function toNumber(cents: number): number {
  return cents / 100;
}
// CUSTOM needs a trimmed label of 1-20 characters; every other unit ignores it.
function validateLabel(
  unit: RoutineGoalUnit,
  label: null | string | undefined,
): { label?: string; ok: true } | { ok: false } {
  if (unit !== RoutineGoalUnit.CUSTOM) {
    return { ok: true };
  }

  const trimmed = (label ?? '').trim();
  const length = [...trimmed].length;

  return length >= 1 && length <= GOAL_UNIT_LABEL_MAX
    ? { label: trimmed, ok: true }
    : { ok: false };
}

export const GoalAmount = { chips, parse, scaleFor, toNumber, validateLabel };
