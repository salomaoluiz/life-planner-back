import { TripChecklistGroup } from '@travel/domain/enum';

// Spec 155 FR 10, 11: the three presets live in code; the applied text is plain text in the request's language.
export type ChecklistLocale = 'en-US' | 'pt-BR';
export interface ChecklistPreset {
  items: PresetItem[];
  key: PresetKey;
  name: string;
}
export interface PresetItem {
  daysBefore?: number;
  group: TripChecklistGroup;
  perTraveler: boolean;
  title: string;
}
export type PresetKey = 'DOMESTIC' | 'HOME' | 'INTERNATIONAL';

export const PRESET_KEYS: PresetKey[] = ['INTERNATIONAL', 'DOMESTIC', 'HOME'];

interface Source {
  daysBefore?: number;
  group: TripChecklistGroup;
  perTraveler?: boolean;
  title: Record<ChecklistLocale, string>;
}

const G = TripChecklistGroup;
const BANK: Source['title'] = {
  'en-US': 'Tell the bank about the trip',
  'pt-BR': 'Avisar o banco da viagem',
};
const DOWNLOAD: Source['title'] = {
  'en-US': 'Download bookings and tickets to the phone',
  'pt-BR': 'Baixar reservas e passagens no celular',
};
const CHECK_IN: Source['title'] = {
  'en-US': 'Online check-in',
  'pt-BR': 'Fazer o check-in online',
};

const SOURCES: Record<PresetKey, { items: Source[]; name: Record<ChecklistLocale, string> }> = {
  DOMESTIC: {
    items: [
      {
        daysBefore: 2,
        group: G.DOCUMENTS,
        perTraveler: true,
        title: { 'en-US': 'Photo ID', 'pt-BR': 'Documento com foto' },
      },
      { daysBefore: 3, group: G.MONEY, title: BANK },
      { daysBefore: 2, group: G.DOCUMENTS, title: DOWNLOAD },
      { daysBefore: 1, group: G.TRANSPORT, title: CHECK_IN },
    ],
    name: { 'en-US': 'Domestic', 'pt-BR': 'Nacional' },
  },
  HOME: {
    items: [
      {
        daysBefore: 7,
        group: G.HOME,
        title: {
          'en-US': 'Who takes care of pets and plants',
          'pt-BR': 'Quem cuida dos pets e das plantas',
        },
      },
      {
        daysBefore: 3,
        group: G.HOME,
        title: { 'en-US': 'Mail and deliveries', 'pt-BR': 'Correspondência e entregas' },
      },
      {
        daysBefore: 1,
        group: G.HOME,
        title: {
          'en-US': 'Empty the fridge and take out the trash',
          'pt-BR': 'Esvaziar a geladeira e tirar o lixo',
        },
      },
      {
        daysBefore: 0,
        group: G.HOME,
        title: {
          'en-US': 'Turn off the gas and unplug appliances',
          'pt-BR': 'Fechar o gás e desligar os aparelhos da tomada',
        },
      },
    ],
    name: { 'en-US': 'Leave the house ready', 'pt-BR': 'Deixar a casa pronta' },
  },
  INTERNATIONAL: {
    items: [
      {
        daysBefore: 90,
        group: G.DOCUMENTS,
        perTraveler: true,
        title: {
          'en-US': 'Passport valid for 6 months',
          'pt-BR': 'Passaporte válido por 6 meses',
        },
      },
      {
        daysBefore: 60,
        group: G.DOCUMENTS,
        perTraveler: true,
        title: {
          'en-US': 'Visa or entry authorization',
          'pt-BR': 'Visto ou autorização de entrada',
        },
      },
      {
        daysBefore: 30,
        group: G.HEALTH,
        title: { 'en-US': 'Travel insurance', 'pt-BR': 'Seguro viagem' },
      },
      {
        daysBefore: 30,
        group: G.HEALTH,
        perTraveler: true,
        title: { 'en-US': 'Required vaccines', 'pt-BR': 'Vacinas exigidas' },
      },
      {
        daysBefore: 14,
        group: G.MONEY,
        title: {
          'en-US': 'International card or currency',
          'pt-BR': 'Cartão internacional ou moeda',
        },
      },
      { daysBefore: 7, group: G.MONEY, title: BANK },
      {
        daysBefore: 7,
        group: G.CONNECTIVITY,
        title: { 'en-US': 'eSIM or local chip', 'pt-BR': 'eSIM ou chip local' },
      },
      {
        daysBefore: 7,
        group: G.CONNECTIVITY,
        title: { 'en-US': 'Plug adapter', 'pt-BR': 'Adaptador de tomada' },
      },
      { daysBefore: 2, group: G.DOCUMENTS, title: DOWNLOAD },
      { daysBefore: 1, group: G.TRANSPORT, title: CHECK_IN },
    ],
    name: { 'en-US': 'International', 'pt-BR': 'Internacional' },
  },
};

export function getPreset(key: PresetKey, locale: ChecklistLocale): ChecklistPreset {
  const source = SOURCES[key];

  return {
    items: source.items.map((item) => ({
      ...(item.daysBefore === undefined ? {} : { daysBefore: item.daysBefore }),
      group: item.group,
      perTraveler: item.perTraveler ?? false,
      title: item.title[locale],
    })),
    key,
    name: source.name[locale],
  };
}

// FR 11: INTERNATIONAL when any destination is outside Brazil, else DOMESTIC.
export function suggestPreset(countryCodes: string[]): 'DOMESTIC' | 'INTERNATIONAL' {
  return countryCodes.some((code) => code.toUpperCase() !== 'BR') ? 'INTERNATIONAL' : 'DOMESTIC';
}
