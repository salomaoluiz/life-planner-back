// Spec 152 FR 20: the new order must hold exactly the booking's ids (no missing, extra or repeated one).
export function isCompleteOrder(currentIds: string[], ids: string[]): boolean {
  return (
    currentIds.length === ids.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => currentIds.includes(id))
  );
}
