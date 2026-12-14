import {
  findPresetByCategoryKey,
  GENERIC_CATEGORY_COLOR,
  GENERIC_CATEGORY_ICON,
  PACKING_CATEGORY_PRESETS,
  PackingPresetKey,
} from '@travel/domain/service/PackingCategoryPresets';

// Spec 156 FR 7: a category named like a preset takes its color, icon and order; any other is grey after them.
export interface PackingCategoryStyle {
  color: string;
  icon: string;
  order: number;
  preset: null | PackingPresetKey;
}

export function categoryStyle(categoryKey: string): PackingCategoryStyle {
  const preset = findPresetByCategoryKey(categoryKey);

  if (!preset) {
    return {
      color: GENERIC_CATEGORY_COLOR,
      icon: GENERIC_CATEGORY_ICON,
      order: PACKING_CATEGORY_PRESETS.length,
      preset: null,
    };
  }

  return {
    color: preset.color,
    icon: preset.icon,
    order: PACKING_CATEGORY_PRESETS.indexOf(preset),
    preset: preset.key,
  };
}
export function compareCategories(
  a: { category: string; categoryKey: string },
  b: { category: string; categoryKey: string },
): number {
  return (
    categoryStyle(a.categoryKey).order - categoryStyle(b.categoryKey).order ||
    a.category.localeCompare(b.category) ||
    a.categoryKey.localeCompare(b.categoryKey)
  );
}
