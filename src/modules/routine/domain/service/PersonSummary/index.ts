import { ReportPersonKind } from '@routine/domain/enum';
import { DoneEntry, ReportUnit } from '@routine/domain/service/ReportOccurrences';
import { roundRate } from '@routine/domain/service/TaskCompletion';

// Spec 183 FR 5-10: the numbers of one person for the period (see the decisions of the plan for what each one counts).
export interface PeopleSummary {
  fairShare: null | number;
  people: PersonCard[];
  unowned: null | UnownedSummary;
}
export interface PersonCard {
  // Marks done by the person that count (decision 2: DONE marks, not closed units).
  done: number;
  formerKey?: string;
  kind: ReportPersonKind;
  // Null on a personal-only scope.
  coveredByOthers: null | number;
  coveredOthers: null | number;
  load: null | number;
  missed: number;
  // Closed times of the person's own turns that were done, by whoever did them (the rate counts these).
  ownDone: number;
  rate: null | number;
  skipped: number;
  userId: null | string;
}
export interface UnownedSummary {
  hasTasks: boolean;
  missed: number;
  skipped: number;
}

export function summarizePeople(input: {
  entries: DoneEntry[];
  familyInScope: boolean;
  formerKeyOf: (userId: null | string) => string;
  memberIds: string[];
  names: ReadonlyMap<string, string>;
  units: ReportUnit[];
  unownedTasks: boolean;
  viewerId: string;
}): PeopleSummary {
  const { entries, familyInScope, formerKeyOf, names, units, viewerId } = input;
  const members = [...new Set(input.memberIds.filter((id) => id !== viewerId))];
  const known = new Set([viewerId, ...members]);
  // A user who is not the viewer nor a member, but holds a counted mark (or a turn), is a former member; a deleted account has no id.
  const formerIds = new Set<string>();
  let deleted = false;

  for (const id of [
    ...entries.map((entry) => entry.doneById),
    ...units.map((unit) => unit.ownerUserId),
  ]) {
    if (id !== null && !known.has(id)) {
      formerIds.add(id);
    }
  }

  if (familyInScope && entries.some((entry) => entry.doneById === null)) {
    deleted = true;
  }

  function cardOf(userId: null | string, kind: ReportPersonKind, formerKey?: string): PersonCard {
    // The deleted account is matched by the null id; a former member by its id.
    function mine(id: null | string): boolean {
      return userId === null ? id === null : id === userId;
    }
    const doneEntries = entries.filter((entry) => mine(entry.doneById));
    const own = units.filter((unit) => userId !== null && unit.ownerUserId === userId);
    const ownDone = count(own, (unit) => unit.outcome === 'DONE');
    const missed = count(own, (unit) => unit.outcome === 'MISSED');
    // Spec 185: a late done (counting from the last time done) weighs against the rate but is not a miss.
    const ownLate = count(own, (unit) => unit.outcome === 'DONE' && unit.late === true);
    const tracked = familyInScope;

    return {
      coveredByOthers: tracked
        ? count(
            entries,
            (entry) => userId !== null && entry.ownerUserId === userId && !mine(entry.doneById),
          )
        : null,
      coveredOthers: tracked
        ? count(doneEntries, (entry) => entry.ownerUserId !== null && entry.ownerUserId !== userId)
        : null,
      done: doneEntries.length,
      ...(formerKey === undefined ? {} : { formerKey }),
      kind,
      load: tracked ? sumLoad(doneEntries) : null,
      missed,
      ownDone,
      rate: roundRate(ownDone - ownLate, missed + ownLate),
      skipped: count(own, (unit) => unit.outcome === 'SKIPPED'),
      userId: kind === ReportPersonKind.FORMER_MEMBER ? null : userId,
    };
  }

  function nameOf(id: string): string {
    return names.get(id) ?? '';
  }
  const sortedMembers = [...members].sort(
    (left, right) => nameOf(left).localeCompare(nameOf(right)) || left.localeCompare(right),
  );
  const cards: PersonCard[] = [cardOf(viewerId, ReportPersonKind.VIEWER)];

  if (familyInScope) {
    for (const id of sortedMembers) {
      cards.push(cardOf(id, ReportPersonKind.MEMBER));
    }

    const former = [
      ...[...formerIds].map((id) => ({
        card: cardOf(id, ReportPersonKind.FORMER_MEMBER, formerKeyOf(id)),
        key: formerKeyOf(id),
      })),
      ...(deleted
        ? [
            {
              card: cardOf(null, ReportPersonKind.FORMER_MEMBER, formerKeyOf(null)),
              key: formerKeyOf(null),
            },
          ]
        : []),
    ].sort((left, right) => left.key.localeCompare(right.key));

    cards.push(...former.map((item) => item.card));
  }

  // The fair share is the total load done by the accepted members (former members are outside it) over their number.
  const memberSet = new Set(input.memberIds);
  const memberTotal = sumLoad(
    entries.filter((entry) => entry.doneById !== null && memberSet.has(entry.doneById)),
  );
  const unownedUnits = units.filter((unit) => unit.ownerUserId === null);

  return {
    fairShare:
      familyInScope && memberSet.size > 0 ? Math.round(memberTotal / memberSet.size) : null,
    people: cards,
    unowned: familyInScope
      ? {
          hasTasks: input.unownedTasks,
          missed: count(unownedUnits, (unit) => unit.outcome === 'MISSED'),
          skipped: count(unownedUnits, (unit) => unit.outcome === 'SKIPPED'),
        }
      : null,
  };
}

function count<T>(items: T[], test: (item: T) => boolean): number {
  return items.reduce((total, item) => total + (test(item) ? 1 : 0), 0);
}
function sumLoad(entries: DoneEntry[]): number {
  return entries.reduce((total, entry) => total + (entry.weight ?? 0), 0);
}
