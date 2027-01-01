import {
  ROUTINE_POINTS_BY_WEIGHT,
  ROUTINE_POINTS_VALUES,
  ROUTINE_TASK_WEIGHT,
} from '@routine/domain/enum';

export { ROUTINE_POINTS_BY_WEIGHT };

// Spec 189 FR 4: the points a DONE mark earns, from the weight stored on the mark (5/10/20/35/50). A mark with a null
// weight (before spec 176) uses the task's current weight; a weight out of 1-5 is clamped.
export function forWeight(weight: null | number, fallback: number): number {
  const value = weight ?? fallback;
  const clamped = Math.min(
    ROUTINE_TASK_WEIGHT.MAX,
    Math.max(ROUTINE_TASK_WEIGHT.MIN, Math.round(value)),
  ) as keyof typeof ROUTINE_POINTS_BY_WEIGHT;

  return ROUTINE_POINTS_BY_WEIGHT[clamped];
}
// The table as the API sends it (`pointsByWeight`, keys are the weights).
export function pointsByWeight(): Record<string, number> {
  return Object.fromEntries(Object.entries(ROUTINE_POINTS_BY_WEIGHT));
}
// True for a value the table can produce (the CHECK of the column).
export function isPointsValue(points: number): boolean {
  return (ROUTINE_POINTS_VALUES as readonly number[]).includes(points);
}
