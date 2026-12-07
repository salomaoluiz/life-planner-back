// Spec 149 FR 10: the suggested categories. They are stored only when an owner uses one (`suggestionKey`). Icon names
// are from the 058 catalog.
export interface PlaceCategoryPreset {
  color: string;
  icon: string;
  key: string;
  names: { 'en-US': string; 'pt-BR': string };
}

export const PLACE_CATEGORY_PRESETS: PlaceCategoryPreset[] = [
  { color: '#E8590C', icon: 'food', key: 'FOOD', names: { 'en-US': 'Food', 'pt-BR': 'Comida' } },
  {
    color: '#7048E8',
    icon: 'art',
    key: 'ATTRACTION',
    names: { 'en-US': 'Attraction/Museum', 'pt-BR': 'Atração/Museu' },
  },
  {
    color: '#2F9E44',
    icon: 'flower',
    key: 'NATURE',
    names: { 'en-US': 'Nature', 'pt-BR': 'Natureza' },
  },
  {
    color: '#D6336C',
    icon: 'shopping',
    key: 'SHOPPING',
    names: { 'en-US': 'Shopping', 'pt-BR': 'Compras' },
  },
  {
    color: '#1C7ED6',
    icon: 'tour',
    key: 'TOUR',
    names: { 'en-US': 'Tour', 'pt-BR': 'Passeio/Tour' },
  },
  {
    color: '#9C36B5',
    icon: 'glass-cocktail',
    key: 'NIGHTLIFE',
    names: { 'en-US': 'Nightlife', 'pt-BR': 'Vida noturna' },
  },
  { color: '#0C8599', icon: 'beach', key: 'BEACH', names: { 'en-US': 'Beach', 'pt-BR': 'Praia' } },
];

export type PresetLanguage = 'en-US' | 'pt-BR';

export function presetByKey(key: string): PlaceCategoryPreset | undefined {
  return PLACE_CATEGORY_PRESETS.find((preset) => preset.key === key);
}
// `Accept-Language` to a preset language (en-US fallback).
export function presetLanguage(header: string | undefined): PresetLanguage {
  return header?.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en-US';
}
