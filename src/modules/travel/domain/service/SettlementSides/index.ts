import { HOUSEHOLD_KEY } from '@travel/domain/enum';
import { SplitGroup } from '@travel/domain/service/SplitGroups';

// Spec 160 FR 2: a stored side belongs to the CURRENT group of its first traveler; the household flag wins.
export function resolveSide(
  side: { household: boolean; travelerIds: string[] },
  groups: SplitGroup[],
): null | string {
  if (side.household) {
    return HOUSEHOLD_KEY;
  }

  const first = side.travelerIds[0];

  return groups.find((group) => group.travelerIds.includes(first))?.key ?? null;
}

// Spec 160 FR 4: both sides in the same group after a later join; kept, but out of every balance.
export function isInternal(from: null | string, to: null | string): boolean {
  return from !== null && from === to;
}
