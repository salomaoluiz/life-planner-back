export interface TimedItem {
  id: string;
  startTime: null | string;
}

// Spec 150 FR 10. `others` are the items of the day without the one being placed. The item goes right before the
// first item whose start is later; else right after the last timed item; else (no timed item, or no start) `fallback`
// (the end on create, where it is on edit). Equal times do not count as later.
export function placeByTime(
  others: TimedItem[],
  startTime: null | string,
  fallback: number,
): number {
  if (startTime === null) {
    return fallback;
  }

  const later = others.findIndex((item) => item.startTime !== null && item.startTime > startTime);

  if (later >= 0) {
    return later;
  }

  let lastTimed = -1;

  others.forEach((item, index) => {
    if (item.startTime !== null) {
      lastTimed = index;
    }
  });

  return lastTimed >= 0 ? lastTimed + 1 : fallback;
}

// Index clamped to 0..length.
export function insertAt(ids: string[], id: string, index: number): string[] {
  const at = Math.max(0, Math.min(index, ids.length));

  return [...ids.slice(0, at), id, ...ids.slice(at)];
}

// Spec 150 FR 9: the sent order must be exactly the current items of the day (otherwise the client is stale).
export function reorder(current: string[], sent: string[]): null | string[] {
  if (sent.length !== current.length || new Set(sent).size !== sent.length) {
    return null;
  }

  const known = new Set(current);

  return sent.every((id) => known.has(id)) ? sent : null;
}

// Moves `id` out of `source` into `target` at `index`; the same list when both are the same day.
export function moveTo(
  source: string[],
  target: string[],
  id: string,
  index: number,
): { source: string[]; target: string[] } {
  const rest = source.filter((item) => item !== id);

  if (source === target) {
    return { source: insertAt(rest, id, index), target: insertAt(rest, id, index) };
  }

  return { source: rest, target: insertAt(target, id, index) };
}
