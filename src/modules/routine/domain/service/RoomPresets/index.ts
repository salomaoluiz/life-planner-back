import { nameKey } from '@routine/domain/service/RoutineRules';

// Spec 185 FR 2: the 7 suggested rooms, seeded once per owner. Names are localized at seed time (unknown locale: en-US).
export const ROOM_PRESET_KEYS = [
  'KITCHEN',
  'BATHROOM',
  'LIVING_ROOM',
  'BEDROOMS',
  'LAUNDRY',
  'YARD',
  'GARAGE',
] as const;
export interface RoomPreset {
  color: string;
  icon: string;
  key: RoomPresetKey;
  name: string;
}
export type RoomPresetKey = (typeof ROOM_PRESET_KEYS)[number];

type Locale = 'en-US' | 'pt-BR';

// The color of a room created from a name that is no suggestion, and its icon.
export const DEFAULT_ROOM_COLOR = '#475467';
export const DEFAULT_ROOM_ICON = 'home';

const SOURCE: Record<
  RoomPresetKey,
  { color: string; icon: string; names: Record<Locale, string> }
> = {
  BATHROOM: {
    color: '#0E7490',
    icon: 'shower',
    names: { 'en-US': 'Bathroom', 'pt-BR': 'Banheiro' },
  },
  BEDROOMS: { color: '#B42318', icon: 'bed', names: { 'en-US': 'Bedrooms', 'pt-BR': 'Quartos' } },
  GARAGE: { color: '#475467', icon: 'garage', names: { 'en-US': 'Garage', 'pt-BR': 'Garagem' } },
  KITCHEN: {
    color: '#C2410C',
    icon: 'silverware-fork-knife',
    names: { 'en-US': 'Kitchen', 'pt-BR': 'Cozinha' },
  },
  LAUNDRY: {
    color: '#15803D',
    icon: 'washing-machine',
    names: { 'en-US': 'Laundry room', 'pt-BR': 'Área de serviço' },
  },
  LIVING_ROOM: {
    color: '#6D28D9',
    icon: 'sofa',
    names: { 'en-US': 'Living room', 'pt-BR': 'Sala' },
  },
  YARD: {
    color: '#047857',
    icon: 'flower',
    names: { 'en-US': 'Balcony/Yard', 'pt-BR': 'Varanda/Quintal' },
  },
};
const LOCALES: Locale[] = ['pt-BR', 'en-US'];

function resolveLocale(locale?: string): Locale {
  return locale === 'pt-BR' ? 'pt-BR' : 'en-US';
}
// A saved name that matches a suggestion in EITHER locale (`Cozinha` and `Kitchen` are both KITCHEN).
export function findRoomPresetByName(
  name: string,
): { color: string; icon: string; key: RoomPresetKey } | undefined {
  const key = nameKey(name);
  const found = ROOM_PRESET_KEYS.find((presetKey) =>
    LOCALES.some((locale) => nameKey(SOURCE[presetKey].names[locale]) === key),
  );

  return found ? { color: SOURCE[found].color, icon: SOURCE[found].icon, key: found } : undefined;
}
export function roomPresetByKey(key: RoomPresetKey, locale?: string): RoomPreset {
  const source = SOURCE[key];

  return {
    color: source.color,
    icon: source.icon,
    key,
    name: source.names[resolveLocale(locale)],
  };
}
// The 7 suggestions in seed order.
export function roomPresets(locale?: string): RoomPreset[] {
  return ROOM_PRESET_KEYS.map((key) => roomPresetByKey(key, locale));
}
