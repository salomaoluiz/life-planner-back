export type GoalLocale = 'en-US' | 'pt-BR';

// Spec 168 FR 14: "Guardar para {nome}" / "Save for {name}".
export function goalItemDescription(name: string, locale: GoalLocale): string {
  return locale === 'en-US' ? `Save for ${name}` : `Guardar para ${name}`;
}
// An existing item keeps its language when a write recalculates it without knowing the locale.
export function localeOfGoalDescription(description: string): GoalLocale {
  return description.startsWith('Save for ') ? 'en-US' : 'pt-BR';
}
// Accent- and case-insensitive key of a goal name (FR 1 uniqueness).
export function goalNameKey(name: string): string {
  return name.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
