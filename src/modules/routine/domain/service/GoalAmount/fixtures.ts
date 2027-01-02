import { RoutineGoalUnit } from '@routine/domain/enum';

// Keep in step with the front mirror (`routineGoalAmount` fixtures): the same cases answer the same way on both sides.
export const PARSE_CASES: {
  unit: RoutineGoalUnit;
  value: number | string;
  want: { cents: number; ok: true } | { ok: false; reason: 'RANGE' | 'SCALE' };
}[] = [
  { unit: RoutineGoalUnit.GLASSES, value: 8, want: { cents: 800, ok: true } },
  { unit: RoutineGoalUnit.GLASSES, value: 1.5, want: { ok: false, reason: 'SCALE' } },
  { unit: RoutineGoalUnit.KM, value: 1.5, want: { cents: 150, ok: true } },
  { unit: RoutineGoalUnit.KM, value: 0.005, want: { ok: false, reason: 'SCALE' } },
  { unit: RoutineGoalUnit.KM, value: 100000.01, want: { ok: false, reason: 'RANGE' } },
  { unit: RoutineGoalUnit.KM, value: 0, want: { ok: false, reason: 'RANGE' } },
  { unit: RoutineGoalUnit.KM, value: '2.5', want: { cents: 250, ok: true } },
  { unit: RoutineGoalUnit.PAGES, value: 100000, want: { cents: 10000000, ok: true } },
];
