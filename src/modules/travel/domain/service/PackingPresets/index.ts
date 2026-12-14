import { PackingQuantityMode } from '@travel/domain/enum';
import {
  getPresetLabel,
  PackingLocale,
  PackingPresetKey,
} from '@travel/domain/service/PackingCategoryPresets';

// Spec 156 FR 15: ONE preset in code, generic items only (the repository is public). The applied text is plain
// text in the request's language and the user can edit it.
export interface PackingPreset {
  items: PackingPresetItem[];
  key: PackingPresetKeyName;
  name: string;
}
export interface PackingPresetItem {
  category: string;
  name: string;
  quantity?: number;
  quantityMax?: number;
  quantityMode: PackingQuantityMode;
}
export type PackingPresetKeyName = 'BASIC';

export const PACKING_PRESET_KEYS: PackingPresetKeyName[] = ['BASIC'];

type Pair = [en: string, pt: string];
interface Source {
  category: PackingPresetKey;
  items: Pair[];
}

const SOURCES: Source[] = [
  {
    category: 'CLOTHES',
    items: [
      ['Panties', 'Calcinhas'],
      ['Tops', 'Tops'],
      ['Socks', 'Meias'],
      ['Glasses case / sunglasses', 'Caixa de óculos/óculos de sol'],
      ['Hand towel', 'Toalha de mão'],
      ['Dress', 'Vestido'],
      ['Pants for the travel day', 'Calça para o dia da viagem'],
      ['T-shirt for the travel day', 'Camiseta para o dia da viagem'],
      ['Sweatshirt for the travel day', 'Moletom para o dia da viagem'],
    ],
  },
  {
    category: 'TOILETRIES',
    items: [
      ['Dental floss', 'Fio dental'],
      ['Toothpaste', 'Creme dental'],
      ['Toothbrush', 'Escova de dentes'],
      ['Shampoo', 'Shampoo'],
      ['Conditioner', 'Condicionador'],
      ['Hair mask', 'Hidratante de cabelo'],
      ['Leave-in', 'Creme de pentear'],
      ['Hand soap', 'Sabonete de mãos'],
      ['Face wash', 'Sabonete de rosto'],
      ['Body soap', 'Sabonete de banho'],
      ['Intimate soap', 'Sabonete íntimo'],
      ['Bath sponge', 'Esponja'],
      ['Bath towel', 'Toalha de banho'],
      ['Deodorant', 'Desodorante'],
      ['Comb', 'Pente'],
      ['Wet wipes', 'Lenço umedecido'],
      ['Lip balm', 'Hidratante labial'],
    ],
  },
  {
    category: 'ELECTRONICS_DOCS',
    items: [
      ['Luggage lock', 'Cadeado de mala'],
      ['Credit card', 'Cartão de crédito'],
      ['Cash', 'Dinheiro físico'],
      ["Driver's license", 'CNH'],
      ['ID document', 'Documento de identificação'],
      ['E-reader', 'Leitor de e-book'],
      ['Tablet', 'Tablet'],
      ['Headphones', 'Fone de ouvido'],
      ['Power bank', 'Carregador portátil'],
      ['Watch charger', 'Carregador do relógio'],
      ['Phone charger', 'Carregador do celular'],
      ['Tablet charger', 'Carregador do tablet'],
      ['Luggage tracker', 'Rastreador'],
    ],
  },
  {
    category: 'MEDICINES',
    items: [
      ['Face mask', 'Máscara simples'],
      ['Pain reliever', 'Analgésico'],
      ['Daily medicines', 'Remédios de uso contínuo'],
      ['Motion sickness medicine', 'Remédio para enjoo'],
      ['Eye drops', 'Colírio'],
      ['Bandages', 'Curativos'],
      ['Earplugs', 'Protetor auricular'],
      ['Water bottle', 'Garrafa de água'],
      ['Sleep mask', 'Máscara de dormir'],
    ],
  },
];
// Fixed quantities of the owner's own list made generic (FR 15).
const FIXED: Record<string, number> = { Panties: 15, Socks: 4, Tops: 10 };

export function getPackingPreset(key: PackingPresetKeyName, locale: PackingLocale): PackingPreset {
  const index = locale === 'pt-BR' ? 1 : 0;

  return {
    items: SOURCES.flatMap((source) =>
      source.items.map((pair) => {
        const fixed = FIXED[pair[0]];

        return {
          category: getPresetLabel(source.category, locale),
          name: pair[index],
          ...(fixed === undefined
            ? { quantityMode: PackingQuantityMode.NONE }
            : { quantity: fixed, quantityMode: PackingQuantityMode.FIXED }),
        };
      }),
    ),
    key,
    name: locale === 'pt-BR' ? 'Mala básica' : 'Basic bag',
  };
}
