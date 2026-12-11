// Spec 155 FR 15: two items are the same when this key, the group and the responsible match (trim, single spaces,
// lower case, no accents).
export function checklistTitleKey(title: string): string {
  return title.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
}
