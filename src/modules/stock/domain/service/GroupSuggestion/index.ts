export interface GroupCandidate {
  id: string;
  idealQuantity?: number;
  minQuantity?: number;
  name: string;
  owner: string;
  ownerId: string;
  quantity: number;
  unit: string;
}
export interface SuggestedGroup {
  idealQuantity?: number;
  items: GroupCandidate[];
  minQuantity?: number;
  // The sum of the minimums/ideals before merging, shown as a hint.
  suggestedName: string;
  sumIdealQuantity?: number;
  sumMinQuantity?: number;
}

function firstWord(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}
function maxOf(values: (number | undefined)[]): number | undefined {
  const defined = values.filter((value): value is number => value !== undefined);

  return defined.length === 0 ? undefined : Math.max(...defined);
}
function sumOf(values: (number | undefined)[]): number | undefined {
  const defined = values.filter((value): value is number => value !== undefined);

  return defined.length === 0 ? undefined : defined.reduce((sum, value) => sum + value, 0);
}

// Spec 133 FR 31: the first word shared by most items (ties: the shortest), else the shortest name.
export function suggestName(names: string[]): string {
  const counts = new Map<string, { count: number; word: string }>();

  for (const name of names) {
    const word = firstWord(name);
    const entry = counts.get(word.toLowerCase());

    counts.set(word.toLowerCase(), { count: (entry?.count ?? 0) + 1, word: entry?.word ?? word });
  }

  const [best] = [...counts.values()].sort(
    (a, b) => b.count - a.count || a.word.length - b.word.length,
  );

  if (best && best.count > 1) {
    return best.word;
  }

  return [...names].sort((a, b) => a.length - b.length)[0] ?? '';
}

// Groups of >= 2 items of the same owner and unit linked by the `similar` predicate (transitive closure).
export function groupSimilar(
  items: GroupCandidate[],
  similar: (a: GroupCandidate, b: GroupCandidate) => boolean,
): SuggestedGroup[] {
  const parent = new Map(items.map((item) => [item.id, item.id]));
  function find(id: string): string {
    const up = parent.get(id) ?? id;

    return up === id ? id : find(up);
  }

  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i];
      const b = items[j];

      if (a.owner === b.owner && a.ownerId === b.ownerId && a.unit === b.unit && similar(a, b)) {
        parent.set(find(a.id), find(b.id));
      }
    }
  }

  const byRoot = new Map<string, GroupCandidate[]>();

  for (const item of items) {
    byRoot.set(find(item.id), [...(byRoot.get(find(item.id)) ?? []), item]);
  }

  return [...byRoot.values()]
    .filter((group) => group.length >= 2)
    .map((group) => ({
      idealQuantity: maxOf(group.map((item) => item.idealQuantity)),
      items: group,
      minQuantity: maxOf(group.map((item) => item.minQuantity)),
      suggestedName: suggestName(group.map((item) => item.name)),
      sumIdealQuantity: sumOf(group.map((item) => item.idealQuantity)),
      sumMinQuantity: sumOf(group.map((item) => item.minQuantity)),
    }));
}
