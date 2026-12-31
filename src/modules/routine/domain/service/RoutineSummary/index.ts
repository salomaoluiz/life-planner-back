import { ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { PeriodBucket, periodBuckets, ReportPeriod } from '@routine/domain/service/ReportPeriod';
import { roundRate } from '@routine/domain/service/TaskCompletion';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface Overview {
  done: number;
  missed: number;
  rate: null | number;
  skipped: number;
}
export interface RoutineRefLite {
  archived: boolean;
  color: string;
  icon: string;
  id: string;
  name: string;
  ownerId: string;
  ownerType: OwnerType;
}
export interface RoutineRow {
  archived: boolean;
  color: string;
  done: number;
  icon: string;
  id: string;
  missed: number;
  name: string;
  owner: { id: string; type: OwnerType };
  rate: null | number;
  skipped: number;
}
export interface SeriesBucket extends PeriodBucket {
  done: number;
  future: boolean;
  missed: number;
}

function tally(units: ReportUnit[]): Overview {
  const done = units.filter((unit) => unit.outcome === 'DONE').length;
  const missed = units.filter((unit) => unit.outcome === 'MISSED').length;
  // Spec 185: a late done (counting from the last time done) weighs against the rate but is not a miss.
  const late = units.filter((unit) => unit.outcome === 'DONE' && unit.late === true).length;

  return {
    done,
    missed,
    rate: roundRate(done - late, missed + late),
    skipped: units.filter((unit) => unit.outcome === 'SKIPPED').length,
  };
}

// Spec 183 FR 4: the closed units of the whole scope (a TIMES_PER_WEEK week is one unit).
export function overviewOf(units: ReportUnit[]): Overview {
  return tally(units);
}
// Percentage points between two rates; null when either has no denominator.
export function rateDelta(current: null | number, previous: null | number): null | number {
  return current === null || previous === null ? null : current - previous;
}
// Spec 183 FR 11: one row per routine with a closed unit, by name (never by performance).
export function summarizeRoutines(
  units: ReportUnit[],
  routines: ReadonlyMap<string, RoutineRefLite>,
): RoutineRow[] {
  const rows: RoutineRow[] = [];

  for (const routine of routines.values()) {
    const own = units.filter((unit) => unit.routineId === routine.id);

    if (own.length === 0) {
      continue;
    }

    const { done, missed, rate, skipped } = tally(own);

    rows.push({
      archived: routine.archived,
      color: routine.color,
      done,
      icon: routine.icon,
      id: routine.id,
      missed,
      name: routine.name,
      owner: { id: routine.ownerId, type: routine.ownerType },
      rate,
      skipped,
    });
  }

  return rows.sort(
    (left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id),
  );
}
// Spec 183 decision 13: done and missed per bucket (a week unit counts on its Sunday); buckets after `countUntil` are future.
export function buildSeries(
  period: Pick<ReportPeriod, 'end' | 'kind' | 'start'>,
  units: ReportUnit[],
  countUntil: string,
): SeriesBucket[] {
  return periodBuckets(period).map((bucket) => {
    const inside = units.filter((unit) => unit.date >= bucket.from && unit.date <= bucket.to);

    return {
      ...bucket,
      done: inside.filter((unit) => unit.outcome === 'DONE').length,
      future: bucket.from > countUntil,
      missed: inside.filter((unit) => unit.outcome === 'MISSED').length,
    };
  });
}
