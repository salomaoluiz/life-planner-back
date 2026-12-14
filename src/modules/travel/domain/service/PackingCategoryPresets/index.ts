import { checklistTitleKey } from '@travel/domain/service/ChecklistTitleKey';

// Spec 156 FR 6: suggested categories live in code, in display order. Icons are 058 catalog names.
export interface PackingCategoryPreset {
  color: string;
  icon: string;
  key: PackingPresetKey;
  label: Record<PackingLocale, string>;
}
export type PackingLocale = 'en-US' | 'pt-BR';
export type PackingPresetKey =
  | 'ACCESSORIES'
  | 'BEACH'
  | 'CLOTHES'
  | 'COLD'
  | 'ELECTRONICS_DOCS'
  | 'KIDS'
  | 'MEDICINES'
  | 'OTHER'
  | 'SHOES'
  | 'TOILETRIES';

export const PACKING_CATEGORY_PRESETS: PackingCategoryPreset[] = [
  {
    color: '#5B8DEF',
    icon: 'tshirt-crew',
    key: 'CLOTHES',
    label: { 'en-US': 'Clothes', 'pt-BR': 'Roupas' },
  },
  {
    color: '#8E6BBF',
    icon: 'shoe-sneaker',
    key: 'SHOES',
    label: { 'en-US': 'Shoes', 'pt-BR': 'Calçados' },
  },
  {
    color: '#2BB6A3',
    icon: 'toothbrush',
    key: 'TOILETRIES',
    label: { 'en-US': 'Toiletries', 'pt-BR': 'Higiene' },
  },
  {
    color: '#E5484D',
    icon: 'pill',
    key: 'MEDICINES',
    label: { 'en-US': 'Medicines', 'pt-BR': 'Remédios' },
  },
  {
    color: '#F5A524',
    icon: 'cellphone-charging',
    key: 'ELECTRONICS_DOCS',
    label: { 'en-US': 'Electronics and documents', 'pt-BR': 'Eletrônicos e documentos' },
  },
  {
    color: '#D6409F',
    icon: 'sunglasses',
    key: 'ACCESSORIES',
    label: { 'en-US': 'Accessories', 'pt-BR': 'Acessórios' },
  },
  { color: '#17A2B8', icon: 'beach', key: 'BEACH', label: { 'en-US': 'Beach', 'pt-BR': 'Praia' } },
  {
    color: '#6C8EAD',
    icon: 'snowflake',
    key: 'COLD',
    label: { 'en-US': 'Cold weather', 'pt-BR': 'Frio' },
  },
  {
    color: '#F76B15',
    icon: 'baby-face-outline',
    key: 'KIDS',
    label: { 'en-US': 'Kids', 'pt-BR': 'Criança' },
  },
  {
    color: '#7A7F87',
    icon: 'bag-suitcase',
    key: 'OTHER',
    label: { 'en-US': 'Other', 'pt-BR': 'Outros' },
  },
];
export const GENERIC_CATEGORY_COLOR = '#9AA0A6';
export const GENERIC_CATEGORY_ICON = 'bag-suitcase';

const BY_LABEL_KEY = new Map(
  PACKING_CATEGORY_PRESETS.flatMap((preset) =>
    (['en-US', 'pt-BR'] as const).map((locale) => [
      checklistTitleKey(preset.label[locale]),
      preset,
    ]),
  ),
);

// The preset whose label (either locale) matches the normalized category key, if any.
export function findPresetByCategoryKey(categoryKey: string): PackingCategoryPreset | undefined {
  return BY_LABEL_KEY.get(categoryKey);
}
export function getPresetLabel(key: PackingPresetKey, locale: PackingLocale): string {
  const preset = PACKING_CATEGORY_PRESETS.find((entry) => entry.key === key);

  return preset ? preset.label[locale] : key;
}
