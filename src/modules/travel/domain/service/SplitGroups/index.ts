import { HOUSEHOLD_KEY, MAX_SPLIT_GROUPS, TripTravelerKind } from '@travel/domain/enum';

export interface SplitGroup {
  key: string;
  // Only stored guest groups carry a name ("Nós" for the household is a client label).
  name: null | string;
  travelerIds: string[];
}
export interface SplitTraveler {
  id: string;
  kind: TripTravelerKind;
  position: number;
  splitGroupId: null | string;
}

function byPosition(a: SplitTraveler, b: SplitTraveler): number {
  return a.position - b.position;
}

// Spec 159 FR 1: the household (every MEMBER, even none), the stored guest groups with 2+ people, and every other
// guest as a group of one. A traveler is in exactly one group.
export function buildGroups(
  travelers: SplitTraveler[],
  stored: { id: string; name: string; position: number }[],
): SplitGroup[] {
  const ordered = [...travelers].sort(byPosition);
  const guests = ordered.filter((traveler) => traveler.kind === TripTravelerKind.GUEST);
  const groups: SplitGroup[] = [
    {
      key: HOUSEHOLD_KEY,
      name: null,
      travelerIds: ordered
        .filter((traveler) => traveler.kind === TripTravelerKind.MEMBER)
        .map((traveler) => traveler.id),
    },
  ];
  const grouped = new Set<string>();

  for (const group of [...stored].sort((a, b) => a.position - b.position)) {
    const members = guests.filter((guest) => guest.splitGroupId === group.id);

    if (members.length >= 2) {
      groups.push({
        key: `GROUP:${group.id}`,
        name: group.name,
        travelerIds: members.map((member) => member.id),
      });
      members.forEach((member) => grouped.add(member.id));
    }
  }

  for (const guest of guests) {
    if (!grouped.has(guest.id)) {
      groups.push({ key: `TRAVELER:${guest.id}`, name: null, travelerIds: [guest.id] });
    }
  }

  return groups;
}

// FR 3: the split section exists only with two or more groups.
export function isSplitAvailable(groups: SplitGroup[]): boolean {
  return groups.length >= 2;
}

// FR 1, 2: only GUEST travelers, 2+ per group, one group per traveler, at most 20 groups.
export function checkGroups(
  groups: { name: string; travelerIds: string[] }[],
  travelers: SplitTraveler[],
): 'SPLIT_GROUP_INVALID' | null {
  if (groups.length > MAX_SPLIT_GROUPS) {
    return 'SPLIT_GROUP_INVALID';
  }

  const guestIds = new Set(
    travelers
      .filter((traveler) => traveler.kind === TripTravelerKind.GUEST)
      .map((traveler) => traveler.id),
  );
  const seen = new Set<string>();

  for (const group of groups) {
    const name = group.name.trim();

    if (name.length < 1 || name.length > 60 || group.travelerIds.length < 2) {
      return 'SPLIT_GROUP_INVALID';
    }

    for (const id of group.travelerIds) {
      if (!guestIds.has(id) || seen.has(id)) {
        return 'SPLIT_GROUP_INVALID';
      }

      seen.add(id);
    }
  }

  return null;
}

// FR 27: removing travelers leaves a group with one person: it is dissolved.
export function dissolveSmallGroups(
  groups: { id: string; travelerIds: string[] }[],
  removedIds: string[],
): { id: string; travelerIds: string[] }[] {
  const removed = new Set(removedIds);

  return groups
    .map((group) => ({
      ...group,
      travelerIds: group.travelerIds.filter((id) => !removed.has(id)),
    }))
    .filter((group) => group.travelerIds.length >= 2);
}

// FR 5: "Ana e Pedro" for the first two names of a new group.
export function defaultGroupName(names: string[]): string {
  return names.slice(0, 2).join(' e ').slice(0, 60);
}
