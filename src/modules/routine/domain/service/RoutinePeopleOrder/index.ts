import { nameKey } from '@routine/domain/service/RoutineRules';

// Spec 189 FR 20 (the 183 rule): the viewer first, then everyone else alphabetically (accent- and case-insensitive); never by
// points, never a position.
export function orderPeople<T extends { name: string; userId: string }>(
  viewerId: string,
  people: readonly T[],
): T[] {
  return [...people].sort((a, b) => {
    const viewerFirst = Number(b.userId === viewerId) - Number(a.userId === viewerId);

    return (
      viewerFirst ||
      nameKey(a.name).localeCompare(nameKey(b.name)) ||
      a.userId.localeCompare(b.userId)
    );
  });
}
