import GoalEntity from '@finance/domain/entity/GoalEntity';
import { GoalTripSourceRef } from '@finance/domain/repository';
import {
  GoalSourceKind,
  GoalSourceMode,
  Overlap,
  OverlapCandidate,
  overlapsOf,
} from '@finance/domain/service/GoalSavings';

export interface OverlapSubject {
  accountId: null | string;
  assetId: null | string;
  cap: null | number;
  kind: GoalSourceKind;
  mode: GoalSourceMode;
}

function idOf(source: Pick<OverlapSubject, 'accountId' | 'assetId'>): string {
  return source.accountId ?? source.assetId ?? '';
}
// An asset and a `WHOLE_BALANCE` account count their whole value.
function useWhole(source: Pick<OverlapSubject, 'kind' | 'mode'>): boolean {
  return source.kind === 'ASSET' || source.mode === 'WHOLE_BALANCE';
}

// Spec 168 FR 6: the sources that are also in another non-archived goal of the owner or in a trip goal (161).
export function computeOverlaps(
  sources: OverlapSubject[],
  others: GoalEntity[],
  trips: GoalTripSourceRef[],
): Overlap[] {
  const candidates: OverlapCandidate[] = [
    ...others
      .filter((goal) => goal.archivedAt === null)
      .flatMap((goal) =>
        goal.sources.map((source) => ({
          capped: source.cap !== null,
          goalId: goal.id,
          id: idOf(source),
          kind: source.kind,
          name: goal.name,
          useWhole: useWhole(source),
        })),
      ),
    ...trips.map((source) => ({
      capped: source.capped,
      id: source.id,
      kind: source.kind,
      name: source.tripName,
      tripId: source.tripId,
      useWhole: true,
    })),
  ];

  return sources.flatMap((source) =>
    overlapsOf(
      {
        capped: source.cap !== null,
        id: idOf(source),
        kind: source.kind,
        useWhole: useWhole(source),
      },
      candidates,
    ),
  );
}
