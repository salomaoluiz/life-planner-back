import { AnalysisClassLink } from '@investment/domain/entity/AnalysisEntity';
import { AnalysisGroupKind, InvestmentAssetClass } from '@investment/domain/enum';

export const MATRIX_LOCALES = ['en-US', 'pt-BR'] as const;
export type MatrixLocale = (typeof MATRIX_LOCALES)[number];
export interface TemplateGroup {
  classes: AnalysisClassLink[];
  key: string;
  kind: AnalysisGroupKind;
  name: string;
  questions: { hint: null | string; text: string }[];
  weight: null | number;
}

interface TemplateSource {
  classes: AnalysisClassLink[];
  key: string;
  kind: AnalysisGroupKind;
  name: Record<MatrixLocale, string>;
  questions: Record<MatrixLocale, string[]>;
  weight: null | number;
}

const { BR_REIT, BR_STOCK, FOREIGN_STOCK } = InvestmentAssetClass;
function link(assetClass: InvestmentAssetClass, isDefault = false): AnalysisClassLink {
  return { assetClass, isDefault };
}

// Spec 142 FR 23: neutral yes/no statements, in both locales. The texts become the owner's data once imported.
const SOURCES: TemplateSource[] = [
  {
    classes: [link(BR_REIT)],
    key: 'BRICK_REITS',
    kind: AnalysisGroupKind.WEIGHTED,
    name: { 'en-US': 'Brick REITs', 'pt-BR': 'FIIs de tijolo' },
    questions: {
      'en-US': [
        'The properties are in prime locations.',
        'Physical vacancy is below 10%.',
        'Financial vacancy is below 10%.',
        'No single tenant is more than 20% of the revenue.',
        'The lease contracts are long and inflation-linked.',
        'The portfolio has more than five properties.',
        'The manager has a history of selling properties above book value.',
        'The price is at or below the net asset value per share.',
      ],
      'pt-BR': [
        'Os imóveis estão em localizações privilegiadas.',
        'A vacância física está abaixo de 10%.',
        'A vacância financeira está abaixo de 10%.',
        'Nenhum inquilino responde por mais de 20% da receita.',
        'Os contratos de locação são longos e atrelados à inflação.',
        'A carteira tem mais de cinco imóveis.',
        'O gestor tem histórico de vender imóveis acima do valor contábil.',
        'O preço está igual ou abaixo do valor patrimonial por cota.',
      ],
    },
    weight: 1,
  },
  {
    classes: [link(BR_REIT)],
    key: 'PAPER_REITS',
    kind: AnalysisGroupKind.WEIGHTED,
    name: { 'en-US': 'Paper REITs', 'pt-BR': 'FIIs de papel' },
    questions: {
      'en-US': [
        'Most of the receivables have high-quality guarantees.',
        'The loan-to-value of the portfolio is below 70%.',
        'Default is below 2% of the portfolio.',
        'The portfolio is diversified across more than ten operations.',
        'The yield spread over the benchmark rate is adequate for the risk.',
        'The indexes of the receivables match the cash needs of the fund.',
        'The price is at or below the net asset value per share.',
      ],
      'pt-BR': [
        'A maior parte dos recebíveis tem garantias de boa qualidade.',
        'O LTV da carteira está abaixo de 70%.',
        'A inadimplência está abaixo de 2% da carteira.',
        'A carteira é diversificada em mais de dez operações.',
        'O spread sobre o indexador é adequado ao risco.',
        'Os indexadores dos recebíveis combinam com as necessidades de caixa do fundo.',
        'O preço está igual ou abaixo do valor patrimonial por cota.',
      ],
    },
    weight: 1,
  },
  {
    classes: [link(BR_REIT, true)],
    key: 'REIT_ELIMINATORY',
    kind: AnalysisGroupKind.ELIMINATORY,
    name: { 'en-US': 'REIT eliminatory', 'pt-BR': 'Eliminatório de FIIs' },
    questions: {
      'en-US': [
        'The fund has more than two years of history.',
        'The daily trading volume is enough to buy and sell comfortably.',
        'The fund has no relevant legal dispute against the manager.',
        'The distributions come from recurring income, not from one-off sales.',
        'The manager is transparent in its reports.',
      ],
      'pt-BR': [
        'O fundo tem mais de dois anos de história.',
        'O volume diário de negociação permite comprar e vender com tranquilidade.',
        'O fundo não tem litígio relevante contra o gestor.',
        'Os rendimentos vêm de receita recorrente, não de vendas pontuais.',
        'O gestor é transparente nos relatórios.',
      ],
    },
    weight: null,
  },
  {
    classes: [link(BR_STOCK, true), link(FOREIGN_STOCK)],
    key: 'STOCK_FUNDAMENTAL',
    kind: AnalysisGroupKind.WEIGHTED,
    name: { 'en-US': 'Fundamental analysis', 'pt-BR': 'Análise fundamentalista' },
    questions: {
      'en-US': [
        'The company has been profitable in each of the last five years.',
        'Revenue grew over the last five years.',
        'Net debt is below three times EBITDA.',
        'Return on equity is above 10%.',
        'The net margin is stable or growing.',
        'The company pays dividends regularly.',
        'The price-to-earnings ratio is below its historical average.',
        'The price-to-book ratio is reasonable for the sector.',
        'Free cash flow is positive.',
        'The share count has not been diluted in recent years.',
      ],
      'pt-BR': [
        'A empresa teve lucro em cada um dos últimos cinco anos.',
        'A receita cresceu nos últimos cinco anos.',
        'A dívida líquida está abaixo de três vezes o EBITDA.',
        'O retorno sobre o patrimônio está acima de 10%.',
        'A margem líquida é estável ou crescente.',
        'A empresa paga dividendos com regularidade.',
        'O preço sobre lucro está abaixo da média histórica.',
        'O preço sobre valor patrimonial é razoável para o setor.',
        'O fluxo de caixa livre é positivo.',
        'O número de ações não foi diluído nos últimos anos.',
      ],
    },
    weight: 1,
  },
  {
    classes: [link(BR_STOCK, true), link(FOREIGN_STOCK, true)],
    key: 'STOCK_QUALITATIVE',
    kind: AnalysisGroupKind.WEIGHTED,
    name: { 'en-US': 'Qualitative analysis', 'pt-BR': 'Análise qualitativa' },
    questions: {
      'en-US': [
        'The business model is simple and easy to understand.',
        'The company has a durable competitive advantage.',
        'The management has a record of good capital allocation.',
        'The controlling shareholders are aligned with minority shareholders.',
        'The company has good corporate governance.',
        'The company is not dependent on a single customer or product.',
      ],
      'pt-BR': [
        'O modelo de negócio é simples e fácil de entender.',
        'A empresa tem uma vantagem competitiva durável.',
        'A gestão tem histórico de boa alocação de capital.',
        'Os controladores estão alinhados com os minoritários.',
        'A empresa tem boa governança corporativa.',
        'A empresa não depende de um único cliente ou produto.',
      ],
    },
    weight: 2,
  },
  {
    classes: [link(BR_STOCK, true), link(FOREIGN_STOCK)],
    key: 'COMPANY_AND_SECTOR',
    kind: AnalysisGroupKind.WEIGHTED,
    name: { 'en-US': 'Company and sector', 'pt-BR': 'Empresa e setor' },
    questions: {
      'en-US': [
        'The sector has long-term growth ahead.',
        'The sector is not subject to heavy regulatory risk.',
        'The company is a leader or among the top players of its sector.',
        'The company is exposed to few commodity price swings.',
        'The sector does not depend on a single economic cycle.',
      ],
      'pt-BR': [
        'O setor tem crescimento de longo prazo pela frente.',
        'O setor não está sujeito a forte risco regulatório.',
        'A empresa é líder ou está entre as principais do setor.',
        'A empresa está exposta a poucas oscilações de preço de commodities.',
        'O setor não depende de um único ciclo econômico.',
      ],
    },
    weight: 1,
  },
  {
    classes: [link(BR_STOCK), link(BR_REIT), link(FOREIGN_STOCK)],
    key: 'PORTFOLIO_CONCENTRATION',
    kind: AnalysisGroupKind.WEIGHTED,
    name: { 'en-US': 'Portfolio concentration', 'pt-BR': 'Concentração da carteira' },
    questions: {
      'en-US': [
        'This asset is below the maximum share I allow for a single asset.',
        'This asset does not overlap with the sector of my largest holdings.',
        'I would still buy it today with the same amount.',
      ],
      'pt-BR': [
        'Este ativo está abaixo da fatia máxima que permito para um único ativo.',
        'Este ativo não se sobrepõe ao setor das minhas maiores posições.',
        'Eu compraria de novo hoje com o mesmo valor.',
      ],
    },
    weight: 1,
  },
];

export function getTemplate(locale: MatrixLocale, keys?: string[]): TemplateGroup[] {
  return SOURCES.filter((source) => keys === undefined || keys.includes(source.key)).map(
    (source) => ({
      classes: source.classes,
      key: source.key,
      kind: source.kind,
      name: source.name[locale],
      questions: source.questions[locale].map((text) => ({ hint: null, text })),
      weight: source.weight,
    }),
  );
}
export const TEMPLATE_KEYS = SOURCES.map((source) => source.key);
