// Spec 149 FR 9: names are unique per owner by this key (trim, lower case, no accents, single spaces).
export function placeNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
