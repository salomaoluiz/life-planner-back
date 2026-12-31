import { nameKey } from '@routine/domain/service/RoutineRules';

export interface RelinkCandidate {
  description: string;
  id: string;
  unit: string;
}
export interface RelinkInput {
  candidates: RelinkCandidate[];
  itemNames: Map<string, string>;
  links: { itemId: string; quantity: number; taskId: string; taskName: string; unit: string }[];
}
export interface RelinkResult {
  cleared: { itemName: string; taskId: string; taskName: string }[];
  moves: { fromItemId: string; taskId: string; toItemId: string }[];
}

// Spec 186 (FR 24): after a routine changes owner, a link follows the item with the same name key (accent and case
// insensitive) and the same unit in the new owner; otherwise it is cleared. Two links of a task landing on the same target:
// the first keeps it, the second is cleared (the primary key is task + item).
export function plan(input: RelinkInput): RelinkResult {
  const moves: RelinkResult['moves'] = [];
  const cleared: RelinkResult['cleared'] = [];
  const taken = new Set<string>();

  for (const link of input.links) {
    const name = input.itemNames.get(link.itemId) ?? '';
    const key = nameKey(name);
    const target = input.candidates.find(
      (candidate) => nameKey(candidate.description) === key && candidate.unit === link.unit,
    );
    const slot = target ? `${link.taskId}:${target.id}` : null;

    if (target && slot && !taken.has(slot)) {
      taken.add(slot);
      moves.push({ fromItemId: link.itemId, taskId: link.taskId, toItemId: target.id });
    } else {
      cleared.push({ itemName: name, taskId: link.taskId, taskName: link.taskName });
    }
  }

  return { cleared, moves };
}
